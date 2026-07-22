// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq, like } from 'drizzle-orm'

import { createDatabase } from '../../server/database/client'
import { evidenceLinks, sources, workRevisions, works } from '../../server/database/schema'
import { commitImport, previewImport } from '../../server/features/import/import.service'
import {
  createManagedWork,
  createNextManagedRevision,
  ActiveRevisionExistsError,
  BaseRevisionConflictError,
  ImmutableRevisionError,
  publishManagedRevision,
  RevisionNotPublishableError,
  submitManagedRevisionForReview,
  UnacknowledgedWarningsError,
  validateManagedRevision
} from '../../server/features/revisions/revision.service'
import { validAdminImport } from '../fixtures/admin-import'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const database = createDatabase(resolveTestDatabaseUrl())
const slugPrefix = 'revision-publishing-integration-'

async function cleanRows() {
  await database.db.delete(works).where(like(works.slug, `${slugPrefix}%`))
}

beforeEach(cleanRows)

afterAll(async () => {
  await cleanRows()
  await database.close()
})

async function createImportedRevision(suffix: string, withEvidence = true) {
  const slug = `${slugPrefix}${suffix}`
  const created = await createManagedWork(database.db, {
    slug,
    title: 'Empty Work',
    unitType: 'episode',
    totalUnits: 4
  })
  const snapshot = {
    ...validAdminImport,
    work: { ...validAdminImport.work, slug },
    evidence: withEvidence ? validAdminImport.evidence : []
  }
  const rawJson = JSON.stringify(snapshot)
  const preview = await previewImport(database.db, { ...created, rawJson })
  const committed = await commitImport(database.db, {
    ...created,
    rawJson,
    contentVersion: preview.contentVersion,
    previewHash: preview.previewHash
  })
  return { ...created, contentVersion: committed.contentVersion }
}

describe('revision publishing lifecycle', () => {
  it('validates, submits and atomically publishes the first revision', async () => {
    const revision = await createImportedRevision('first')

    const validation = await validateManagedRevision(database.db, revision)
    expect(validation).toMatchObject({
      revisionId: revision.revisionId,
      contentVersion: 2,
      issues: []
    })

    await submitManagedRevisionForReview(database.db, revision)
    const published = await publishManagedRevision(database.db, {
      ...revision,
      acknowledgedWarningIds: []
    })

    expect(published).toMatchObject({ version: 1, status: 'published' })
    const [work] = await database.db.select().from(works).where(eq(works.id, revision.workId))
    const [storedRevision] = await database.db.select().from(workRevisions)
      .where(eq(workRevisions.id, revision.revisionId))
    expect(work?.currentPublishedRevisionId).toBe(revision.revisionId)
    expect(storedRevision?.status).toBe('published')
    expect(storedRevision?.publishedAt).toBeInstanceOf(Date)
  })

  it('requires explicit acknowledgement of every warning', async () => {
    const revision = await createImportedRevision('warning', false)
    const validation = await validateManagedRevision(database.db, revision)
    const warningIds = validation.issues
      .filter(issue => issue.severity === 'warning')
      .map(issue => issue.id)
    expect(warningIds).toEqual([
      'relationship.missing_evidence:relationship:aria:friend:borin'
    ])
    await submitManagedRevisionForReview(database.db, revision)

    await expect(publishManagedRevision(database.db, {
      ...revision,
      acknowledgedWarningIds: []
    })).rejects.toBeInstanceOf(UnacknowledgedWarningsError)

    const [unchangedWork] = await database.db.select().from(works)
      .where(eq(works.id, revision.workId))
    const [reviewRevision] = await database.db.select().from(workRevisions)
      .where(eq(workRevisions.id, revision.revisionId))
    expect(unchangedWork?.currentPublishedRevisionId).toBeNull()
    expect(reviewRevision?.status).toBe('review')

    await expect(publishManagedRevision(database.db, {
      ...revision,
      acknowledgedWarningIds: warningIds
    })).resolves.toMatchObject({ status: 'published' })
  })

  it('blocks review and publish when validation has blocking issues', async () => {
    const slug = `${slugPrefix}blocking`
    const created = await createManagedWork(database.db, {
      slug,
      title: 'Empty Work',
      unitType: 'episode',
      totalUnits: 4
    })
    const rawJson = JSON.stringify({
      ...validAdminImport,
      work: { ...validAdminImport.work, slug },
      layouts: {
        ...validAdminImport.layouts,
        free: { positions: { aria: { x: 1, y: 1 } } }
      }
    })
    const preview = await previewImport(database.db, { ...created, rawJson })
    await commitImport(database.db, {
      ...created,
      rawJson,
      contentVersion: 1,
      previewHash: preview.previewHash
    })

    await expect(submitManagedRevisionForReview(database.db, {
      ...created,
      contentVersion: 2
    })).rejects.toBeInstanceOf(RevisionNotPublishableError)
  })

  it('keeps a published revision immutable', async () => {
    const revision = await createImportedRevision('immutable')
    await submitManagedRevisionForReview(database.db, revision)
    await publishManagedRevision(database.db, {
      ...revision,
      acknowledgedWarningIds: []
    })

    const rawJson = JSON.stringify({
      ...validAdminImport,
      work: { ...validAdminImport.work, slug: `${slugPrefix}immutable` }
    })
    const previewHash = (await previewImport(database.db, {
      ...revision,
      rawJson
    })).previewHash
    await expect(commitImport(database.db, {
      ...revision,
      rawJson,
      previewHash
    })).rejects.toBeInstanceOf(ImmutableRevisionError)
  })

  it('clones the complete published snapshot into one isolated V2 draft', async () => {
    const first = await createImportedRevision('clone')
    await submitManagedRevisionForReview(database.db, first)
    await publishManagedRevision(database.db, {
      ...first,
      acknowledgedWarningIds: []
    })

    const second = await createNextManagedRevision(database.db, { workId: first.workId })

    expect(second).toMatchObject({
      workId: first.workId,
      version: 2,
      contentVersion: 1,
      baseRevisionId: first.revisionId
    })
    expect(second.revisionId).not.toBe(first.revisionId)

    const [firstSources, secondSources, firstEvidence, secondEvidence] = await Promise.all([
      database.db.select().from(sources).where(eq(sources.revisionId, first.revisionId)),
      database.db.select().from(sources).where(eq(sources.revisionId, second.revisionId)),
      database.db.select().from(evidenceLinks).where(eq(evidenceLinks.revisionId, first.revisionId)),
      database.db.select().from(evidenceLinks).where(eq(evidenceLinks.revisionId, second.revisionId))
    ])
    expect(secondSources.map(item => item.stableKey)).toEqual(firstSources.map(item => item.stableKey))
    expect(secondSources[0]?.id).not.toBe(firstSources[0]?.id)
    expect(secondEvidence[0]?.sourceId).toBe(secondSources[0]?.id)
    expect(secondEvidence[0]?.sourceId).not.toBe(firstEvidence[0]?.sourceId)

    await expect(createNextManagedRevision(database.db, { workId: first.workId }))
      .rejects.toBeInstanceOf(ActiveRevisionExistsError)
  })

  it('does not expose V2 work metadata before V2 is published', async () => {
    const first = await createImportedRevision('metadata')
    await submitManagedRevisionForReview(database.db, first)
    await publishManagedRevision(database.db, {
      ...first,
      acknowledgedWarningIds: []
    })
    const second = await createNextManagedRevision(database.db, { workId: first.workId })
    const changedSlug = `${slugPrefix}metadata-v2`
    const rawJson = JSON.stringify({
      ...validAdminImport,
      work: {
        ...validAdminImport.work,
        slug: changedSlug,
        title: 'V2 private title'
      }
    })
    const preview = await previewImport(database.db, { ...second, rawJson })
    const committed = await commitImport(database.db, {
      ...second,
      rawJson,
      contentVersion: second.contentVersion,
      previewHash: preview.previewHash
    })

    const [beforePublish] = await database.db.select().from(works).where(eq(works.id, first.workId))
    expect(beforePublish).toMatchObject({
      slug: `${slugPrefix}metadata`,
      title: validAdminImport.work.title,
      currentPublishedRevisionId: first.revisionId
    })

    await submitManagedRevisionForReview(database.db, { ...second, ...committed })
    await publishManagedRevision(database.db, {
      ...second,
      ...committed,
      acknowledgedWarningIds: []
    })
    const [afterPublish] = await database.db.select().from(works).where(eq(works.id, first.workId))
    expect(afterPublish).toMatchObject({
      slug: changedSlug,
      title: 'V2 private title',
      currentPublishedRevisionId: second.revisionId
    })
  })

  it('leaves the public pointer unchanged when a V2 base becomes stale', async () => {
    const first = await createImportedRevision('stale-base')
    await submitManagedRevisionForReview(database.db, first)
    await publishManagedRevision(database.db, { ...first, acknowledgedWarningIds: [] })
    const second = await createNextManagedRevision(database.db, { workId: first.workId })
    await submitManagedRevisionForReview(database.db, second)

    const [newerPublished] = await database.db.insert(workRevisions).values({
      workId: first.workId,
      version: 3,
      status: 'published',
      baseRevisionId: first.revisionId,
      slug: `${slugPrefix}stale-base`,
      title: validAdminImport.work.title,
      unitType: validAdminImport.work.unitType,
      totalUnits: validAdminImport.work.totalUnits,
      publishedAt: new Date()
    }).returning({ id: workRevisions.id })
    if (!newerPublished) throw new Error('Fixture revision was not created')
    await database.db.update(workRevisions).set({ status: 'archived' })
      .where(eq(workRevisions.id, first.revisionId))
    await database.db.update(works).set({ currentPublishedRevisionId: newerPublished.id })
      .where(eq(works.id, first.workId))

    await expect(publishManagedRevision(database.db, {
      ...second,
      acknowledgedWarningIds: []
    })).rejects.toBeInstanceOf(BaseRevisionConflictError)

    const [work] = await database.db.select().from(works).where(eq(works.id, first.workId))
    const [unchangedDraft] = await database.db.select().from(workRevisions)
      .where(eq(workRevisions.id, second.revisionId))
    expect(work?.currentPublishedRevisionId).toBe(newerPublished.id)
    expect(unchangedDraft?.status).toBe('review')
  })

  it('rolls back the whole publish when draft public metadata conflicts', async () => {
    const first = await createImportedRevision('publish-rollback')
    await submitManagedRevisionForReview(database.db, first)
    await publishManagedRevision(database.db, { ...first, acknowledgedWarningIds: [] })
    const second = await createNextManagedRevision(database.db, { workId: first.workId })
    const conflictingSlug = `${slugPrefix}occupied-public-slug`
    await createManagedWork(database.db, {
      slug: conflictingSlug,
      title: 'Slug owner',
      unitType: 'episode',
      totalUnits: 1
    })
    const rawJson = JSON.stringify({
      ...validAdminImport,
      work: { ...validAdminImport.work, slug: conflictingSlug }
    })
    const preview = await previewImport(database.db, { ...second, rawJson })
    const committed = await commitImport(database.db, {
      ...second,
      rawJson,
      contentVersion: second.contentVersion,
      previewHash: preview.previewHash
    })
    await submitManagedRevisionForReview(database.db, { ...second, ...committed })

    await expect(publishManagedRevision(database.db, {
      ...second,
      ...committed,
      acknowledgedWarningIds: []
    })).rejects.toThrow()

    const [work] = await database.db.select().from(works).where(eq(works.id, first.workId))
    const [firstStored] = await database.db.select().from(workRevisions)
      .where(eq(workRevisions.id, first.revisionId))
    const [secondStored] = await database.db.select().from(workRevisions)
      .where(eq(workRevisions.id, second.revisionId))
    expect(work?.currentPublishedRevisionId).toBe(first.revisionId)
    expect(firstStored?.status).toBe('published')
    expect(secondStored?.status).toBe('review')
  })
})
