// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq, inArray } from 'drizzle-orm'

import { workGraphSchema } from '../../app/features/graph/graph.schema'
import { createDatabase } from '../../server/database/client'
import { workSnapshots, works } from '../../server/database/schema'
import { createPublicWorkRepository } from '../../server/features/works/public-work.repository'
import { fictionalSnapshot } from '../fixtures/fictional-work'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const database = createDatabase(resolveTestDatabaseUrl())
const repository = createPublicWorkRepository(database.db)
const ids = {
  work: '00000000-0000-4000-8000-000000000001',
  empty: '00000000-0000-4000-8000-000000000002',
  other: '00000000-0000-4000-8000-000000000003',
  alphaB: '00000000-0000-4000-8000-000000000004',
  alphaA: '00000000-0000-4000-8000-000000000005',
  snapshot: '00000000-0000-4000-8000-000000000011',
  otherSnapshot: '00000000-0000-4000-8000-000000000012',
  alphaBSnapshot: '00000000-0000-4000-8000-000000000013',
  alphaASnapshot: '00000000-0000-4000-8000-000000000014'
} as const

async function cleanRows() {
  await database.db.delete(works).where(inArray(works.id, [
    ids.work, ids.empty, ids.other, ids.alphaA, ids.alphaB
  ]))
}

async function seedCurrentSnapshot() {
  await database.db.insert(works).values([
    {
      id: ids.work,
      slug: 'the-signal-repository-test',
      title: 'The Signal',
      unitType: 'episode',
      totalUnits: 4
    },
    {
      id: ids.empty,
      slug: 'empty-repository-test',
      title: 'Empty Work',
      unitType: 'chapter',
      totalUnits: 1
    },
    {
      id: ids.other,
      slug: 'other-repository-test',
      title: 'Other Work',
      unitType: 'episode',
      totalUnits: 4
    }
  ])
  await database.db.insert(workSnapshots).values([
    {
      id: ids.snapshot,
      workId: ids.work,
      version: 2,
      schemaVersion: 1,
      payload: {
        ...fictionalSnapshot,
        work: { ...fictionalSnapshot.work, slug: 'the-signal-repository-test' }
      },
      contentHash: 'a'.repeat(64)
    },
    {
      id: ids.otherSnapshot,
      workId: ids.other,
      version: 1,
      schemaVersion: 1,
      payload: {
        ...fictionalSnapshot,
        work: { ...fictionalSnapshot.work, slug: 'other-repository-test', title: 'Other Work' }
      },
      contentHash: 'b'.repeat(64)
    }
  ])
  await database.db.update(works).set({ currentSnapshotId: ids.snapshot }).where(eq(works.id, ids.work))
  await database.db.update(works).set({ currentSnapshotId: ids.otherSnapshot }).where(eq(works.id, ids.other))
}

beforeEach(async () => {
  await cleanRows()
  await seedCurrentSnapshot()
})

afterAll(async () => {
  try {
    await cleanRows()
  } finally {
    await database.close()
  }
})

describe('public work repository', () => {
  it('lists only current snapshots in deterministic title and slug order', async () => {
    await database.db.insert(works).values([
      { id: ids.alphaB, slug: 'alpha-b-repository-test', title: 'Alpha Work', unitType: 'chapter', totalUnits: 4 },
      { id: ids.alphaA, slug: 'alpha-a-repository-test', title: 'Alpha Work', unitType: 'episode', totalUnits: 4 }
    ])
    await database.db.insert(workSnapshots).values([
      { id: ids.alphaBSnapshot, workId: ids.alphaB, version: 1, schemaVersion: 1, payload: fictionalSnapshot, contentHash: 'c'.repeat(64) },
      { id: ids.alphaASnapshot, workId: ids.alphaA, version: 3, schemaVersion: 1, payload: fictionalSnapshot, contentHash: 'd'.repeat(64) }
    ])
    await database.db.update(works).set({ currentSnapshotId: ids.alphaBSnapshot }).where(eq(works.id, ids.alphaB))
    await database.db.update(works).set({ currentSnapshotId: ids.alphaASnapshot }).where(eq(works.id, ids.alphaA))

    const catalogue = await repository.listPublishedWorks()
    const ownedIds = new Set([ids.work, ids.other, ids.alphaA, ids.alphaB])
    const ownedCatalogue = catalogue.filter(work => ownedIds.has(work.id))

    expect(ownedCatalogue.map(work => work.slug)).toEqual([
      'alpha-a-repository-test',
      'alpha-b-repository-test',
      'other-repository-test',
      'the-signal-repository-test'
    ])
    expect(ownedCatalogue[0]?.revision).toEqual({ id: ids.alphaASnapshot, version: 3 })
    expect(catalogue.some(work => work.id === ids.empty)).toBe(false)
  })

  it('maps the current private snapshot to a public graph DTO', async () => {
    const graph = await repository.getPublishedGraphBySlug('the-signal-repository-test')

    expect(workGraphSchema.parse(graph)).toEqual(graph)
    expect(graph?.revision).toEqual({ id: ids.snapshot, version: 2 })
    expect(graph?.characters.map(character => character.key)).toEqual(['aria', 'borin', 'cato'])
    expect(JSON.stringify(graph)).not.toMatch(/sources|evidence|contentHash|payload/)
  })

  it('returns null without a current pointer or when the pointer belongs to another work', async () => {
    await expect(repository.getPublishedGraphBySlug('empty-repository-test')).resolves.toBeNull()

    await database.db.update(works).set({ currentSnapshotId: ids.otherSnapshot }).where(eq(works.id, ids.work))
    await expect(repository.getPublishedGraphBySlug('the-signal-repository-test')).resolves.toBeNull()
  })
})
