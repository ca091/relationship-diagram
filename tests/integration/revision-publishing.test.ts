// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq, like } from 'drizzle-orm'

import { createDatabase } from '../../server/database/client'
import { workRevisions, works } from '../../server/database/schema'
import { commitImport, previewImport } from '../../server/features/import/import.service'
import {
  createManagedWork,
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
})
