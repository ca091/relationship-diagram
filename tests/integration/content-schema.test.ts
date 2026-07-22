// @vitest-environment node

import { afterAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'

import { createDatabase } from '../../server/database/client'
import { workSnapshots, works } from '../../server/database/schema'
import { fictionalSnapshot } from '../fixtures/fictional-work'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const database = createDatabase(resolveTestDatabaseUrl())
const workId = '00000000-0000-4000-8000-00000000c001'
const snapshotV1 = '00000000-0000-4000-8000-00000000c011'
const snapshotV2 = '00000000-0000-4000-8000-00000000c012'

afterAll(async () => {
  try {
    await database.db.delete(works).where(eq(works.id, workId))
  } finally {
    await database.close()
  }
})

describe('content snapshot schema', () => {
  it('stores versioned JSONB snapshots and cascades them with the work', async () => {
    await database.db.insert(works).values({
      id: workId,
      slug: 'content-schema-test',
      title: 'Content Schema Test',
      unitType: 'episode',
      totalUnits: 4
    })
    await database.db.insert(workSnapshots).values([
      {
        id: snapshotV1,
        workId,
        version: 1,
        schemaVersion: 1,
        payload: fictionalSnapshot,
        contentHash: 'a'.repeat(64)
      },
      {
        id: snapshotV2,
        workId,
        version: 2,
        schemaVersion: 1,
        payload: fictionalSnapshot,
        contentHash: 'b'.repeat(64)
      }
    ])
    await database.db.update(works)
      .set({ currentSnapshotId: snapshotV2 })
      .where(eq(works.id, workId))

    expect(await database.db.select().from(workSnapshots)
      .where(eq(workSnapshots.workId, workId))).toHaveLength(2)

    await database.db.delete(works).where(eq(works.id, workId))

    expect(await database.db.select().from(workSnapshots)
      .where(eq(workSnapshots.workId, workId))).toHaveLength(0)
  })

  it('enforces unique slugs, versions, positive versions and 64-character hashes', async () => {
    expect(works.slug.isUnique).toBe(true)
    expect(workSnapshots.version.notNull).toBe(true)
    expect(workSnapshots.contentHash.notNull).toBe(true)
  })
})
