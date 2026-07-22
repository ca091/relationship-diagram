// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { and, count, eq, like } from 'drizzle-orm'

import { createDatabase } from '../../server/database/client'
import {
  characters,
  evidenceLinks,
  graphLayouts,
  relationships,
  sources,
  workRevisions,
  works
} from '../../server/database/schema'
import {
  ContentVersionConflictError,
  createManagedWork
} from '../../server/features/revisions/revision.service'
import {
  commitImport,
  ImportPreviewMismatchError,
  previewImport
} from '../../server/features/import/import.service'
import { validAdminImport } from '../fixtures/admin-import'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const database = createDatabase(resolveTestDatabaseUrl())
const slugPrefix = 'revision-import-integration-'

async function cleanRows() {
  await database.db.delete(works).where(like(works.slug, `${slugPrefix}%`))
}

beforeEach(cleanRows)

afterAll(async () => {
  await cleanRows()
  await database.close()
})

function targetSnapshot(slug: string) {
  return {
    ...validAdminImport,
    work: { ...validAdminImport.work, slug }
  }
}

describe('revision import lifecycle', () => {
  it('creates an empty V1 draft and previews without writing', async () => {
    const created = await createManagedWork(database.db, {
      slug: `${slugPrefix}preview`,
      title: 'Empty Work',
      unitType: 'episode',
      totalUnits: 4
    })
    const rawJson = JSON.stringify(targetSnapshot(`${slugPrefix}preview`))

    const preview = await previewImport(database.db, {
      workId: created.workId,
      revisionId: created.revisionId,
      rawJson
    })

    expect(created).toMatchObject({ version: 1, contentVersion: 1 })
    expect(preview).toMatchObject({
      revisionId: created.revisionId,
      contentVersion: 1,
      diff: {
        characters: { added: ['aria', 'borin'], updated: [], removed: [] },
        relationships: { added: ['aria:friend:borin'], updated: [], removed: [] }
      }
    })
    expect(preview.previewHash).toMatch(/^[a-f0-9]{64}$/)

    const [characterCount] = await database.db.select({ value: count() })
      .from(characters)
      .where(eq(characters.revisionId, created.revisionId))
    const [revision] = await database.db.select()
      .from(workRevisions)
      .where(eq(workRevisions.id, created.revisionId))

    expect(characterCount?.value).toBe(0)
    expect(revision?.contentVersion).toBe(1)
  })

  it('commits the exact preview once and rejects stale reuse', async () => {
    const created = await createManagedWork(database.db, {
      slug: `${slugPrefix}commit`,
      title: 'Empty Work',
      unitType: 'episode',
      totalUnits: 4
    })
    const rawJson = JSON.stringify(targetSnapshot(`${slugPrefix}commit`))
    const preview = await previewImport(database.db, {
      workId: created.workId,
      revisionId: created.revisionId,
      rawJson
    })

    const committed = await commitImport(database.db, {
      workId: created.workId,
      revisionId: created.revisionId,
      rawJson,
      contentVersion: preview.contentVersion,
      previewHash: preview.previewHash
    })

    expect(committed.contentVersion).toBe(2)

    const [[characterCount], [relationshipCount], [sourceCount], [evidenceCount], layouts] = await Promise.all([
      database.db.select({ value: count() }).from(characters)
        .where(eq(characters.revisionId, created.revisionId)),
      database.db.select({ value: count() }).from(relationships)
        .where(eq(relationships.revisionId, created.revisionId)),
      database.db.select({ value: count() }).from(sources)
        .where(eq(sources.revisionId, created.revisionId)),
      database.db.select({ value: count() }).from(evidenceLinks)
        .where(eq(evidenceLinks.revisionId, created.revisionId)),
      database.db.select().from(graphLayouts)
        .where(eq(graphLayouts.revisionId, created.revisionId))
    ])
    expect([characterCount?.value, relationshipCount?.value, sourceCount?.value, evidenceCount?.value])
      .toEqual([2, 1, 1, 1])
    expect(layouts).toHaveLength(2)

    await expect(commitImport(database.db, {
      workId: created.workId,
      revisionId: created.revisionId,
      rawJson,
      contentVersion: preview.contentVersion,
      previewHash: preview.previewHash
    })).rejects.toBeInstanceOf(ContentVersionConflictError)
  })

  it('rejects a mismatched preview hash without writing', async () => {
    const created = await createManagedWork(database.db, {
      slug: `${slugPrefix}hash`,
      title: 'Empty Work',
      unitType: 'episode',
      totalUnits: 4
    })
    const rawJson = JSON.stringify(targetSnapshot(`${slugPrefix}hash`))

    await expect(commitImport(database.db, {
      workId: created.workId,
      revisionId: created.revisionId,
      rawJson,
      contentVersion: 1,
      previewHash: '0'.repeat(64)
    })).rejects.toBeInstanceOf(ImportPreviewMismatchError)

    const [revision] = await database.db.select()
      .from(workRevisions)
      .where(eq(workRevisions.id, created.revisionId))
    expect(revision?.contentVersion).toBe(1)
  })

  it('keeps draft metadata private even when its future public slug conflicts', async () => {
    const first = await createManagedWork(database.db, {
      slug: `${slugPrefix}rollback-source`,
      title: 'Rollback Source',
      unitType: 'episode',
      totalUnits: 4
    })
    await createManagedWork(database.db, {
      slug: `${slugPrefix}rollback-conflict`,
      title: 'Conflicting Work',
      unitType: 'episode',
      totalUnits: 4
    })
    const initialRaw = JSON.stringify(targetSnapshot(`${slugPrefix}rollback-source`))
    const initialPreview = await previewImport(database.db, {
      workId: first.workId,
      revisionId: first.revisionId,
      rawJson: initialRaw
    })
    await commitImport(database.db, {
      workId: first.workId,
      revisionId: first.revisionId,
      rawJson: initialRaw,
      contentVersion: 1,
      previewHash: initialPreview.previewHash
    })

    const conflictingRaw = JSON.stringify(targetSnapshot(`${slugPrefix}rollback-conflict`))
    const conflictingPreview = await previewImport(database.db, {
      workId: first.workId,
      revisionId: first.revisionId,
      rawJson: conflictingRaw
    })

    await expect(commitImport(database.db, {
      workId: first.workId,
      revisionId: first.revisionId,
      rawJson: conflictingRaw,
      contentVersion: 2,
      previewHash: conflictingPreview.previewHash
    })).resolves.toEqual({ contentVersion: 3 })

    const [revision] = await database.db.select()
      .from(workRevisions)
      .where(and(
        eq(workRevisions.id, first.revisionId),
        eq(workRevisions.workId, first.workId)
      ))
    const [characterCount] = await database.db.select({ value: count() })
      .from(characters)
      .where(eq(characters.revisionId, first.revisionId))
    const [publicWork] = await database.db.select().from(works).where(eq(works.id, first.workId))
    expect(revision).toMatchObject({
      contentVersion: 3,
      slug: `${slugPrefix}rollback-conflict`
    })
    expect(publicWork?.slug).toBe(`${slugPrefix}rollback-source`)
    expect(characterCount?.value).toBe(2)
  })
})
