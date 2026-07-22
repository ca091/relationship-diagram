import { and, asc, eq } from 'drizzle-orm'

import type { WorkGraphDTO } from '../../../app/features/graph/graph.schema'
import { getDatabase, type Database } from '../../database/client'
import { workSnapshots, works } from '../../database/schema'
import { toWorkGraphDTO } from './work-graph.mapper'

export interface PublishedWorkSummaryDTO {
  readonly id: string
  readonly slug: string
  readonly title: string
  readonly unitType: 'episode' | 'chapter'
  readonly totalUnits: number
  readonly revision: {
    readonly id: string
    readonly version: number
  }
}

const currentSnapshotJoin = and(
  eq(workSnapshots.id, works.currentSnapshotId),
  eq(workSnapshots.workId, works.id)
)

export function createPublicWorkRepository(db: Database) {
  async function listPublishedWorks(): Promise<readonly PublishedWorkSummaryDTO[]> {
    const rows = await db
      .select({
        id: works.id,
        slug: works.slug,
        title: works.title,
        unitType: works.unitType,
        totalUnits: works.totalUnits,
        snapshotId: workSnapshots.id,
        snapshotVersion: workSnapshots.version
      })
      .from(works)
      .innerJoin(workSnapshots, currentSnapshotJoin)
      .orderBy(asc(works.title), asc(works.slug))

    return rows.map(row => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      unitType: row.unitType,
      totalUnits: row.totalUnits,
      revision: { id: row.snapshotId, version: row.snapshotVersion }
    }))
  }

  async function getPublishedGraphBySlug(slug: string): Promise<WorkGraphDTO | null> {
    const [row] = await db
      .select({
        workId: works.id,
        snapshotId: workSnapshots.id,
        snapshotVersion: workSnapshots.version,
        payload: workSnapshots.payload
      })
      .from(works)
      .innerJoin(workSnapshots, currentSnapshotJoin)
      .where(eq(works.slug, slug))
      .limit(1)

    return row
      ? toWorkGraphDTO(row.workId, row.snapshotId, row.snapshotVersion, row.payload)
      : null
  }

  return { getPublishedGraphBySlug, listPublishedWorks }
}

export function getPublishedGraphBySlug(slug: string): Promise<WorkGraphDTO | null> {
  return createPublicWorkRepository(getDatabase()).getPublishedGraphBySlug(slug)
}

export function listPublishedWorks(): Promise<readonly PublishedWorkSummaryDTO[]> {
  return createPublicWorkRepository(getDatabase()).listPublishedWorks()
}
