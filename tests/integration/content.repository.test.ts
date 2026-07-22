// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { asc, eq, like } from 'drizzle-orm'

import { createDatabase } from '../../server/database/client'
import { workSnapshots, works } from '../../server/database/schema'
import {
  ContentDeleteConfirmationError,
  ContentPreconditionError,
  ContentSlugConflictError
} from '../../server/features/content/content.errors'
import { createContentRepository } from '../../server/features/content/content.repository'
import { fictionalSnapshot } from '../fixtures/fictional-work'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const database = createDatabase(resolveTestDatabaseUrl())
const repository = createContentRepository(database.db, 3)
const slug = 'content-repository-test'

const snapshotFor = (title: string) => ({
  ...fictionalSnapshot,
  work: { ...fictionalSnapshot.work, slug, title }
})

async function cleanRows() {
  await database.db.delete(works).where(like(works.slug, 'content-repository-test%'))
}

beforeEach(cleanRows)
afterAll(async () => {
  try {
    await cleanRows()
  } finally {
    await database.close()
  }
})

describe('content repository', () => {
  it('creates V1 and exposes current/list/version reads', async () => {
    const created = await repository.create(snapshotFor('Version One'))

    expect(created.snapshot.version).toBe(1)
    expect(created.work.slug).toBe(slug)
    expect((await repository.listWorks()).find(work => work.slug === slug)).toMatchObject({
      id: created.work.id,
      slug,
      currentSnapshotId: created.snapshot.id,
      currentVersion: 1
    })
    await expect(repository.getCurrent(created.work.id)).resolves.toEqual(created)
    await expect(repository.getVersion(created.work.id, 1)).resolves.toEqual(created)
    await expect(repository.listVersions(created.work.id)).resolves.toEqual([
      expect.objectContaining({ version: 1, id: created.snapshot.id })
    ])
  })

  it('rejects duplicate slugs', async () => {
    await repository.create(snapshotFor('First'))
    await expect(repository.create(snapshotFor('Second')))
      .rejects.toBeInstanceOf(ContentSlugConflictError)
  })

  it('creates V2 but treats identical content as a no-op', async () => {
    const first = await repository.create(snapshotFor('Version One'))
    const second = await repository.replace(first.work.id, first.snapshot.id, snapshotFor('Version Two'))
    const repeated = await repository.replace(first.work.id, second.snapshot.id, snapshotFor('Version Two'))

    expect(second.snapshot.version).toBe(2)
    expect(repeated).toEqual(second)
    expect(await repository.listVersions(first.work.id)).toHaveLength(2)
  })

  it('rejects stale replacements', async () => {
    const first = await repository.create(snapshotFor('Version One'))
    const second = await repository.replace(first.work.id, first.snapshot.id, snapshotFor('Version Two'))

    await expect(repository.replace(first.work.id, first.snapshot.id, snapshotFor('Stale Three')))
      .rejects.toBeInstanceOf(ContentPreconditionError)
    expect((await repository.getCurrent(first.work.id)).snapshot.id).toBe(second.snapshot.id)
  })

  it('retains only the newest configured number of snapshots', async () => {
    let current = await repository.create(snapshotFor('Version One'))
    for (const title of ['Version Two', 'Version Three', 'Version Four']) {
      current = await repository.replace(current.work.id, current.snapshot.id, snapshotFor(title))
    }

    expect((await repository.listVersions(current.work.id)).map(item => item.version)).toEqual([4, 3, 2])
    const rows = await database.db.select().from(workSnapshots)
      .where(eq(workSnapshots.workId, current.work.id))
      .orderBy(asc(workSnapshots.version))
    expect(rows.map(row => row.version)).toEqual([2, 3, 4])
  })

  it('requires the current snapshot and exact slug before permanent deletion', async () => {
    const created = await repository.create(snapshotFor('Delete Me'))

    await expect(repository.delete(created.work.id, created.snapshot.id, 'wrong-slug'))
      .rejects.toBeInstanceOf(ContentDeleteConfirmationError)
    await expect(repository.delete(created.work.id, '00000000-0000-4000-8000-000000000099', slug))
      .rejects.toBeInstanceOf(ContentPreconditionError)

    await repository.delete(created.work.id, created.snapshot.id, slug)
    expect(await database.db.select().from(works).where(eq(works.id, created.work.id))).toEqual([])
    expect(await database.db.select().from(workSnapshots).where(eq(workSnapshots.workId, created.work.id))).toEqual([])
  })
})
