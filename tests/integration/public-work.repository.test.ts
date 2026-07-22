// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq, inArray } from 'drizzle-orm'

import { workGraphSchema } from '../../app/features/graph/graph.schema'
import { createDatabase } from '../../server/database/client'
import {
  characters,
  factions,
  graphLayouts,
  relationships,
  workRevisions,
  works
} from '../../server/database/schema'
import { createPublicWorkRepository } from '../../server/features/works/public-work.repository'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const databaseUrl = resolveTestDatabaseUrl()

const ids = {
  work: '00000000-0000-4000-8000-000000000001',
  emptyWork: '00000000-0000-4000-8000-000000000002',
  otherWork: '00000000-0000-4000-8000-000000000003',
  catalogueWorkB: '00000000-0000-4000-8000-000000000004',
  catalogueWorkA: '00000000-0000-4000-8000-000000000005',
  publishedRevision: '00000000-0000-4000-8000-000000000011',
  draftRevision: '00000000-0000-4000-8000-000000000012',
  otherRevision: '00000000-0000-4000-8000-000000000013'
} as const

const database = createDatabase(databaseUrl)
const repository = createPublicWorkRepository(database.db)

function revisionMetadata(input: {
  slug: string
  title: string
  unitType: 'episode' | 'chapter'
  totalUnits: number
}) {
  return input
}

async function cleanTestRows() {
  await database.db.delete(works).where(inArray(works.id, [
    ids.work,
    ids.emptyWork,
    ids.otherWork,
    ids.catalogueWorkA,
    ids.catalogueWorkB
  ]))
}

async function seedPublishedSnapshot() {
  await database.db.insert(works).values([
    {
      id: ids.work,
      slug: 'the-signal-repository-test',
      title: 'The Signal',
      unitType: 'episode',
      totalUnits: 4
    },
    {
      id: ids.emptyWork,
      slug: 'empty-repository-test',
      title: 'Empty Work',
      unitType: 'chapter',
      totalUnits: 1
    },
    {
      id: ids.otherWork,
      slug: 'other-repository-test',
      title: 'Other Work',
      unitType: 'episode',
      totalUnits: 1
    }
  ])

  await database.db.insert(workRevisions).values([
    {
      id: ids.publishedRevision,
      workId: ids.work,
      version: 1,
      status: 'published',
      ...revisionMetadata({
        slug: 'the-signal-repository-test',
        title: 'The Signal',
        unitType: 'episode',
        totalUnits: 4
      }),
      publishedAt: new Date('2026-01-01T00:00:00.000Z')
    },
    {
      id: ids.draftRevision,
      workId: ids.work,
      version: 2,
      status: 'draft',
      ...revisionMetadata({
        slug: 'draft-the-signal-repository-test',
        title: 'Draft The Signal',
        unitType: 'episode',
        totalUnits: 5
      })
    },
    {
      id: ids.otherRevision,
      workId: ids.otherWork,
      version: 1,
      status: 'published',
      ...revisionMetadata({
        slug: 'other-repository-test',
        title: 'Other Work',
        unitType: 'episode',
        totalUnits: 1
      }),
      publishedAt: new Date('2026-01-01T00:00:00.000Z')
    }
  ])

  await database.db.update(works)
    .set({ currentPublishedRevisionId: ids.publishedRevision })
    .where(eq(works.id, ids.work))

  await database.db.insert(factions).values([
    {
      id: '00000000-0000-4000-8000-000000000102',
      revisionId: ids.publishedRevision,
      stableKey: 'freefolk',
      name: 'Freefolk',
      sortOrder: 1
    },
    {
      id: '00000000-0000-4000-8000-000000000101',
      revisionId: ids.publishedRevision,
      stableKey: 'wardens',
      name: 'Wardens',
      description: 'Keepers of the city gates.',
      sortOrder: 1
    },
    {
      id: '00000000-0000-4000-8000-000000000103',
      revisionId: ids.draftRevision,
      stableKey: 'draft-faction',
      name: 'Draft Faction',
      sortOrder: 1
    }
  ])

  await database.db.insert(characters).values([
    {
      id: '00000000-0000-4000-8000-000000000201',
      revisionId: ids.publishedRevision,
      stableKey: 'borin',
      name: 'Borin Hale',
      aliases: [],
      summary: 'A Freefolk guide who aids Aria.',
      factionKey: 'freefolk',
      importance: 2,
      introducedAt: 2,
      revealedAt: 2,
      sortOrder: 1
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      revisionId: ids.publishedRevision,
      stableKey: 'aria',
      name: 'Aria Venn',
      aliases: ['The Scout'],
      summary: 'A Warden scout following a strange signal.',
      factionKey: 'wardens',
      importance: 3,
      introducedAt: 1,
      revealedAt: 1,
      sortOrder: 1
    },
    {
      id: '00000000-0000-4000-8000-000000000203',
      revisionId: ids.draftRevision,
      stableKey: 'draft-character',
      name: 'Draft Character',
      aliases: ['Draft Alias'],
      summary: 'Draft-only character data.',
      factionKey: 'draft-faction',
      importance: 1,
      introducedAt: 1,
      revealedAt: 1,
      sortOrder: 1
    }
  ])

  await database.db.insert(relationships).values([
    {
      id: '00000000-0000-4000-8000-000000000301',
      revisionId: ids.publishedRevision,
      stableKey: 'borin:loyalty:aria',
      sourceKey: 'borin',
      targetKey: 'aria',
      type: 'loyalty',
      label: 'Returns the favor',
      directed: true,
      strength: 1,
      activeFrom: 2,
      revealedAt: 2,
      sortOrder: 1
    },
    {
      id: '00000000-0000-4000-8000-000000000302',
      revisionId: ids.publishedRevision,
      stableKey: 'aria:friend:borin',
      sourceKey: 'aria',
      targetKey: 'borin',
      type: 'friend',
      label: 'Trusted allies',
      directed: false,
      strength: 2,
      activeFrom: 2,
      revealedAt: 2,
      summary: 'They trust each other.',
      sortOrder: 1
    },
    {
      id: '00000000-0000-4000-8000-000000000303',
      revisionId: ids.draftRevision,
      stableKey: 'draft-character:other:draft-character',
      sourceKey: 'draft-character',
      targetKey: 'draft-character',
      type: 'other',
      label: 'Draft Relationship',
      directed: false,
      strength: 1,
      activeFrom: 1,
      revealedAt: 1,
      sortOrder: 1
    }
  ])

  await database.db.insert(graphLayouts).values([
    {
      revisionId: ids.publishedRevision,
      mode: 'free',
      positions: { aria: { x: 999, y: 999 } }
    },
    {
      revisionId: ids.publishedRevision,
      mode: 'faction',
      positions: {
        aria: { x: 0, y: 0 },
        borin: { x: 200, y: 0 }
      }
    },
    {
      revisionId: ids.draftRevision,
      mode: 'faction',
      positions: { 'draft-character': { x: 500, y: 500 } }
    }
  ])
}

beforeEach(async () => {
  await cleanTestRows()
  await seedPublishedSnapshot()
})

afterAll(async () => {
  try {
    await cleanTestRows()
  } finally {
    await database.close()
  }
})

describe('public work repository', () => {
  it('lists only current published revisions in deterministic title and slug order', async () => {
    await database.db.insert(works).values([
      {
        id: ids.catalogueWorkB,
        slug: 'alpha-b-repository-test',
        title: 'Alpha Work',
        unitType: 'chapter',
        totalUnits: 2
      },
      {
        id: ids.catalogueWorkA,
        slug: 'alpha-a-repository-test',
        title: 'Alpha Work',
        unitType: 'episode',
        totalUnits: 3
      }
    ])
    await database.db.insert(workRevisions).values([
      {
        id: '00000000-0000-4000-8000-000000000014',
        workId: ids.catalogueWorkB,
        version: 1,
        status: 'published',
        ...revisionMetadata({
          slug: 'alpha-b-repository-test',
          title: 'Alpha Work',
          unitType: 'chapter',
          totalUnits: 2
        })
      },
      {
        id: '00000000-0000-4000-8000-000000000015',
        workId: ids.catalogueWorkA,
        version: 2,
        status: 'published',
        ...revisionMetadata({
          slug: 'alpha-a-repository-test',
          title: 'Alpha Work',
          unitType: 'episode',
          totalUnits: 3
        })
      }
    ])
    await database.db.update(works)
      .set({ currentPublishedRevisionId: '00000000-0000-4000-8000-000000000014' })
      .where(eq(works.id, ids.catalogueWorkB))
    await database.db.update(works)
      .set({ currentPublishedRevisionId: '00000000-0000-4000-8000-000000000015' })
      .where(eq(works.id, ids.catalogueWorkA))

    const catalogue = await repository.listPublishedWorks()

    expect(catalogue.map(work => work.slug)).toEqual([
      'alpha-a-repository-test',
      'alpha-b-repository-test',
      'the-signal-repository-test'
    ])
    expect(catalogue[0]).toEqual({
      id: ids.catalogueWorkA,
      slug: 'alpha-a-repository-test',
      title: 'Alpha Work',
      unitType: 'episode',
      totalUnits: 3,
      revision: { id: '00000000-0000-4000-8000-000000000015', version: 2 }
    })
    expect(JSON.stringify(catalogue)).not.toMatch(/draft|currentPublishedRevisionId|publishedAt/i)
  })

  it('follows the published pointer instead of a newer draft revision', async () => {
    const graph = await repository.getPublishedGraphBySlug('the-signal-repository-test')

    expect(graph?.revision).toEqual({ id: ids.publishedRevision, version: 1 })
    expect(graph?.characters.map(character => character.key)).toEqual(['aria', 'borin'])
    expect(JSON.stringify(graph)).not.toContain('draft-')
  })

  it('returns null for missing works and works without a published pointer', async () => {
    await expect(repository.getPublishedGraphBySlug('missing-repository-test')).resolves.toBeNull()
    await expect(repository.getPublishedGraphBySlug('empty-repository-test')).resolves.toBeNull()
  })

  it('rejects pointers to draft or foreign-work revisions', async () => {
    await database.db.update(works)
      .set({ currentPublishedRevisionId: ids.draftRevision })
      .where(eq(works.id, ids.work))
    await expect(repository.getPublishedGraphBySlug('the-signal-repository-test')).resolves.toBeNull()

    await database.db.update(works)
      .set({ currentPublishedRevisionId: ids.otherRevision })
      .where(eq(works.id, ids.work))
    await expect(repository.getPublishedGraphBySlug('the-signal-repository-test')).resolves.toBeNull()
  })

  it('orders snapshot collections by sort order and then stable key', async () => {
    const graph = await repository.getPublishedGraphBySlug('the-signal-repository-test')

    expect(graph?.factions.map(faction => faction.key)).toEqual(['freefolk', 'wardens'])
    expect(graph?.characters.map(character => character.key)).toEqual(['aria', 'borin'])
    expect(graph?.relationships.map(relationship => relationship.key)).toEqual([
      'aria:friend:borin',
      'borin:loyalty:aria'
    ])
  })

  it('returns both saved layouts with stable-key positions and only the public DTO', async () => {
    const graph = await repository.getPublishedGraphBySlug('the-signal-repository-test')

    expect(workGraphSchema.parse(graph)).toEqual(graph)
    expect(graph?.layouts).toEqual({
      free: {
        positions: { aria: { x: 999, y: 999 } }
      },
      faction: {
        positions: {
          aria: { x: 0, y: 0 },
          borin: { x: 200, y: 0 }
        }
      }
    })
    expect(graph).not.toHaveProperty('status')
    expect(graph).not.toHaveProperty('revision.status')
    expect(graph).not.toHaveProperty('currentPublishedRevisionId')
    expect(graph?.factions[0]).not.toHaveProperty('id')
    expect(graph?.characters[0]).not.toHaveProperty('sortOrder')
    expect(JSON.stringify(graph)).not.toContain('draft')
  })
})
