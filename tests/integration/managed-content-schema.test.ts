// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { inArray } from 'drizzle-orm'

import { createDatabase } from '../../server/database/client'
import {
  evidenceLinks,
  sources,
  workRevisions,
  works
} from '../../server/database/schema'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const ids = {
  work: '10000000-0000-4000-8000-000000000001',
  draft: '10000000-0000-4000-8000-000000000011',
  secondActive: '10000000-0000-4000-8000-000000000012',
  published: '10000000-0000-4000-8000-000000000013',
  source: '10000000-0000-4000-8000-000000000021',
  firstEvidence: '10000000-0000-4000-8000-000000000031',
  secondEvidence: '10000000-0000-4000-8000-000000000032'
} as const

const database = createDatabase(resolveTestDatabaseUrl())
const revisionMetadata = {
  slug: 'managed-content-schema-test',
  title: 'Managed Content Schema Test',
  unitType: 'chapter' as const,
  totalUnits: 2
}

async function cleanRows() {
  await database.db.delete(works).where(inArray(works.id, [ids.work]))
}

async function seedWork() {
  await database.db.insert(works).values({
    id: ids.work,
    slug: 'managed-content-schema-test',
    title: 'Managed Content Schema Test',
    unitType: 'chapter',
    totalUnits: 2
  })
}

beforeEach(async () => {
  await cleanRows()
  await seedWork()
})

afterAll(async () => {
  await cleanRows()
  await database.close()
})

describe('managed content database constraints', () => {
  it('allows only one active draft or review revision per work', async () => {
    await database.db.insert(workRevisions).values({
      id: ids.draft,
      workId: ids.work,
      version: 1,
      status: 'draft',
      ...revisionMetadata
    })

    await expect(database.db.insert(workRevisions).values({
      id: ids.secondActive,
      workId: ids.work,
      version: 2,
      status: 'review',
      ...revisionMetadata
    })).rejects.toThrow()

    await expect(database.db.insert(workRevisions).values({
      id: ids.published,
      workId: ids.work,
      version: 2,
      status: 'published',
      ...revisionMetadata
    })).resolves.toBeDefined()
  })

  it('defaults content versions and managed provenance', async () => {
    const [revision] = await database.db.insert(workRevisions).values({
      id: ids.draft,
      workId: ids.work,
      version: 1,
      status: 'draft',
      ...revisionMetadata
    }).returning()

    expect(revision?.contentVersion).toBe(1)
    expect(revision?.updatedAt).toBeInstanceOf(Date)
  })

  it('rejects duplicate evidence targets for the same source', async () => {
    await database.db.insert(workRevisions).values({
      id: ids.draft,
      workId: ids.work,
      version: 1,
      status: 'draft',
      ...revisionMetadata
    })
    await database.db.insert(sources).values({
      id: ids.source,
      revisionId: ids.draft,
      stableKey: 'official-guide',
      url: 'https://example.test/guide',
      title: 'Official Guide',
      domain: 'example.test'
    })
    await database.db.insert(evidenceLinks).values({
      id: ids.firstEvidence,
      revisionId: ids.draft,
      targetKind: 'relationship',
      targetKey: 'hero:friend:guide',
      sourceId: ids.source
    })

    await expect(database.db.insert(evidenceLinks).values({
      id: ids.secondEvidence,
      revisionId: ids.draft,
      targetKind: 'relationship',
      targetKey: 'hero:friend:guide',
      sourceId: ids.source
    })).rejects.toThrow()
  })
})
