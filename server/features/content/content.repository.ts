import { and, desc, eq, inArray, ne } from 'drizzle-orm'

import {
  workSnapshotInputSchema,
  type WorkSnapshotInput
} from '../../../app/features/graph/work-snapshot.schema'
import { getDatabase, type Database } from '../../database/client'
import { workSnapshots, works } from '../../database/schema'
import {
  ContentDeleteConfirmationError,
  ContentNotFoundError,
  ContentPreconditionError,
  ContentSlugConflictError
} from './content.errors'
import { hashSnapshot } from './snapshot-hash'

export interface ContentWorkSummary {
  id: string
  slug: string
  title: string
  unitType: 'episode' | 'chapter'
  totalUnits: number
  currentSnapshotId: string
  currentVersion: number
  updatedAt: Date
}

export interface ContentVersionSummary {
  id: string
  version: number
  contentHash: string
  createdAt: Date
}

export interface ContentSnapshotRecord {
  work: {
    id: string
    slug: string
    title: string
    unitType: 'episode' | 'chapter'
    totalUnits: number
    createdAt: Date
    updatedAt: Date
  }
  snapshot: ContentVersionSummary & { payload: WorkSnapshotInput }
}

export interface ContentRepository {
  listWorks(): Promise<ContentWorkSummary[]>
  getCurrent(workId: string): Promise<ContentSnapshotRecord>
  listVersions(workId: string): Promise<ContentVersionSummary[]>
  getVersion(workId: string, version: number): Promise<ContentSnapshotRecord>
  create(snapshot: WorkSnapshotInput): Promise<ContentSnapshotRecord>
  replace(workId: string, expectedSnapshotId: string, snapshot: WorkSnapshotInput): Promise<ContentSnapshotRecord>
  delete(workId: string, expectedSnapshotId: string, confirmedSlug: string): Promise<void>
}

export function resolveRetention(environment: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(environment.CONTENT_SNAPSHOT_RETENTION)
  return Number.isInteger(parsed) && parsed >= 2 && parsed <= 100 ? parsed : 10
}

function toRecord(row: {
  workId: string
  slug: string
  title: string
  unitType: 'episode' | 'chapter'
  totalUnits: number
  workCreatedAt: Date
  workUpdatedAt: Date
  snapshotId: string
  version: number
  contentHash: string
  payload: WorkSnapshotInput
  snapshotCreatedAt: Date
}): ContentSnapshotRecord {
  return {
    work: {
      id: row.workId,
      slug: row.slug,
      title: row.title,
      unitType: row.unitType,
      totalUnits: row.totalUnits,
      createdAt: row.workCreatedAt,
      updatedAt: row.workUpdatedAt
    },
    snapshot: {
      id: row.snapshotId,
      version: row.version,
      contentHash: row.contentHash,
      payload: workSnapshotInputSchema.parse(row.payload),
      createdAt: row.snapshotCreatedAt
    }
  }
}

export function createContentRepository(
  db: Database,
  retention = resolveRetention()
): ContentRepository {
  const currentSelection = {
    workId: works.id,
    slug: works.slug,
    title: works.title,
    unitType: works.unitType,
    totalUnits: works.totalUnits,
    workCreatedAt: works.createdAt,
    workUpdatedAt: works.updatedAt,
    snapshotId: workSnapshots.id,
    version: workSnapshots.version,
    contentHash: workSnapshots.contentHash,
    payload: workSnapshots.payload,
    snapshotCreatedAt: workSnapshots.createdAt
  }

  async function listWorks(): Promise<ContentWorkSummary[]> {
    const rows = await db.select({
      id: works.id,
      slug: works.slug,
      title: works.title,
      unitType: works.unitType,
      totalUnits: works.totalUnits,
      currentSnapshotId: workSnapshots.id,
      currentVersion: workSnapshots.version,
      updatedAt: works.updatedAt
    }).from(works).innerJoin(workSnapshots, and(
      eq(workSnapshots.id, works.currentSnapshotId),
      eq(workSnapshots.workId, works.id)
    )).orderBy(works.slug)
    return rows
  }

  async function getCurrent(workId: string): Promise<ContentSnapshotRecord> {
    const [row] = await db.select(currentSelection).from(works).innerJoin(workSnapshots, and(
      eq(workSnapshots.id, works.currentSnapshotId),
      eq(workSnapshots.workId, works.id)
    )).where(eq(works.id, workId)).limit(1)
    if (!row) throw new ContentNotFoundError()
    return toRecord(row)
  }

  async function getVersion(workId: string, version: number): Promise<ContentSnapshotRecord> {
    const [row] = await db.select(currentSelection).from(works).innerJoin(workSnapshots, and(
      eq(workSnapshots.workId, works.id),
      eq(workSnapshots.version, version)
    )).where(eq(works.id, workId)).limit(1)
    if (!row) throw new ContentNotFoundError()
    return toRecord(row)
  }

  async function listVersions(workId: string): Promise<ContentVersionSummary[]> {
    const rows = await db.select({
      id: workSnapshots.id,
      version: workSnapshots.version,
      contentHash: workSnapshots.contentHash,
      createdAt: workSnapshots.createdAt
    }).from(workSnapshots).where(eq(workSnapshots.workId, workId))
      .orderBy(desc(workSnapshots.version))
    if (rows.length === 0) throw new ContentNotFoundError()
    return rows
  }

  async function create(snapshotInput: WorkSnapshotInput): Promise<ContentSnapshotRecord> {
    const snapshot = workSnapshotInputSchema.parse(snapshotInput)
    return db.transaction(async (tx) => {
      const [conflict] = await tx.select({ id: works.id }).from(works)
        .where(eq(works.slug, snapshot.work.slug)).limit(1)
      if (conflict) throw new ContentSlugConflictError()

      const [work] = await tx.insert(works).values({
        slug: snapshot.work.slug,
        title: snapshot.work.title,
        unitType: snapshot.work.unitType,
        totalUnits: snapshot.work.totalUnits
      }).returning()
      if (!work) throw new Error('Work insert did not return a row')
      const [created] = await tx.insert(workSnapshots).values({
        workId: work.id,
        version: 1,
        schemaVersion: 1,
        payload: snapshot,
        contentHash: hashSnapshot(snapshot)
      }).returning()
      if (!created) throw new Error('Snapshot insert did not return a row')
      const [updatedWork] = await tx.update(works).set({
        currentSnapshotId: created.id,
        updatedAt: new Date()
      }).where(eq(works.id, work.id)).returning()
      if (!updatedWork) throw new Error('Work pointer update did not return a row')

      return toRecord({
        workId: updatedWork.id,
        slug: updatedWork.slug,
        title: updatedWork.title,
        unitType: updatedWork.unitType,
        totalUnits: updatedWork.totalUnits,
        workCreatedAt: updatedWork.createdAt,
        workUpdatedAt: updatedWork.updatedAt,
        snapshotId: created.id,
        version: created.version,
        contentHash: created.contentHash,
        payload: created.payload,
        snapshotCreatedAt: created.createdAt
      })
    })
  }

  async function replace(
    workId: string,
    expectedSnapshotId: string,
    snapshotInput: WorkSnapshotInput
  ): Promise<ContentSnapshotRecord> {
    const snapshot = workSnapshotInputSchema.parse(snapshotInput)
    return db.transaction(async (tx) => {
      const [work] = await tx.select().from(works).where(eq(works.id, workId)).for('update').limit(1)
      if (!work || !work.currentSnapshotId) throw new ContentNotFoundError()
      if (work.currentSnapshotId !== expectedSnapshotId) throw new ContentPreconditionError()

      const [current] = await tx.select().from(workSnapshots)
        .where(and(eq(workSnapshots.id, work.currentSnapshotId), eq(workSnapshots.workId, workId)))
        .limit(1)
      if (!current) throw new ContentNotFoundError()
      const contentHash = hashSnapshot(snapshot)
      if (current.contentHash === contentHash) return toRecord({
        workId: work.id,
        slug: work.slug,
        title: work.title,
        unitType: work.unitType,
        totalUnits: work.totalUnits,
        workCreatedAt: work.createdAt,
        workUpdatedAt: work.updatedAt,
        snapshotId: current.id,
        version: current.version,
        contentHash: current.contentHash,
        payload: current.payload,
        snapshotCreatedAt: current.createdAt
      })

      const [slugConflict] = await tx.select({ id: works.id }).from(works)
        .where(and(eq(works.slug, snapshot.work.slug), ne(works.id, workId)))
        .limit(1)
      if (slugConflict) throw new ContentSlugConflictError()
      const [created] = await tx.insert(workSnapshots).values({
        workId,
        version: current.version + 1,
        schemaVersion: 1,
        payload: snapshot,
        contentHash
      }).returning()
      if (!created) throw new Error('Snapshot insert did not return a row')
      const [updatedWork] = await tx.update(works).set({
        slug: snapshot.work.slug,
        title: snapshot.work.title,
        unitType: snapshot.work.unitType,
        totalUnits: snapshot.work.totalUnits,
        currentSnapshotId: created.id,
        updatedAt: new Date()
      }).where(eq(works.id, workId)).returning()
      if (!updatedWork) throw new Error('Work pointer update did not return a row')

      const retained = await tx.select({ id: workSnapshots.id }).from(workSnapshots)
        .where(eq(workSnapshots.workId, workId)).orderBy(desc(workSnapshots.version))
      const expiredIds = retained.slice(retention).map(item => item.id)
      if (expiredIds.length > 0) {
        await tx.delete(workSnapshots).where(inArray(workSnapshots.id, expiredIds))
      }

      return toRecord({
        workId: updatedWork.id,
        slug: updatedWork.slug,
        title: updatedWork.title,
        unitType: updatedWork.unitType,
        totalUnits: updatedWork.totalUnits,
        workCreatedAt: updatedWork.createdAt,
        workUpdatedAt: updatedWork.updatedAt,
        snapshotId: created.id,
        version: created.version,
        contentHash: created.contentHash,
        payload: created.payload,
        snapshotCreatedAt: created.createdAt
      })
    })
  }

  async function deleteWork(
    workId: string,
    expectedSnapshotId: string,
    confirmedSlug: string
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const [work] = await tx.select().from(works).where(eq(works.id, workId)).for('update').limit(1)
      if (!work || !work.currentSnapshotId) throw new ContentNotFoundError()
      if (work.currentSnapshotId !== expectedSnapshotId) throw new ContentPreconditionError()
      if (work.slug !== confirmedSlug) throw new ContentDeleteConfirmationError()
      await tx.delete(works).where(eq(works.id, workId))
    })
  }

  return {
    listWorks,
    getCurrent,
    listVersions,
    getVersion,
    create,
    replace,
    delete: deleteWork
  }
}

export function getContentRepository(): ContentRepository {
  return createContentRepository(getDatabase())
}
