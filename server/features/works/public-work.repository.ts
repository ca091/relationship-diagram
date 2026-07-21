import { and, asc, eq } from 'drizzle-orm'

import { workGraphSchema, type WorkGraphDTO } from '../../../app/features/graph/graph.schema'
import { getDatabase, type Database } from '../../database/client'
import {
  characters,
  factions,
  graphLayouts,
  relationships,
  workRevisions,
  works,
  type GraphPositions
} from '../../database/schema'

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

export function createPublicWorkRepository(db: Database) {
  async function listPublishedWorks(): Promise<readonly PublishedWorkSummaryDTO[]> {
    const rows = await db
      .select({
        id: works.id,
        slug: works.slug,
        title: works.title,
        unitType: works.unitType,
        totalUnits: works.totalUnits,
        revisionId: workRevisions.id,
        revisionVersion: workRevisions.version
      })
      .from(works)
      .innerJoin(workRevisions, and(
        eq(workRevisions.id, works.currentPublishedRevisionId),
        eq(workRevisions.workId, works.id),
        eq(workRevisions.status, 'published')
      ))
      .orderBy(asc(works.title), asc(works.slug))

    return rows.map(row => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      unitType: row.unitType,
      totalUnits: row.totalUnits,
      revision: {
        id: row.revisionId,
        version: row.revisionVersion
      }
    }))
  }

  async function getPublishedGraphBySlug(slug: string): Promise<WorkGraphDTO | null> {
    const [snapshot] = await db
      .select({
        workId: works.id,
        slug: works.slug,
        title: works.title,
        unitType: works.unitType,
        totalUnits: works.totalUnits,
        revisionId: workRevisions.id,
        revisionVersion: workRevisions.version
      })
      .from(works)
      .innerJoin(workRevisions, and(
        eq(workRevisions.id, works.currentPublishedRevisionId),
        eq(workRevisions.workId, works.id),
        eq(workRevisions.status, 'published')
      ))
      .where(eq(works.slug, slug))
      .limit(1)

    if (!snapshot) return null

    const [factionRows, characterRows, relationshipRows, layoutRows] = await Promise.all([
      db.select().from(factions)
        .where(eq(factions.revisionId, snapshot.revisionId))
        .orderBy(asc(factions.sortOrder), asc(factions.stableKey)),
      db.select().from(characters)
        .where(eq(characters.revisionId, snapshot.revisionId))
        .orderBy(asc(characters.sortOrder), asc(characters.stableKey)),
      db.select().from(relationships)
        .where(eq(relationships.revisionId, snapshot.revisionId))
        .orderBy(asc(relationships.sortOrder), asc(relationships.stableKey)),
      db.select().from(graphLayouts)
        .where(eq(graphLayouts.revisionId, snapshot.revisionId))
    ])

    const mappedLayouts = Object.fromEntries(layoutRows.map(row => [
      row.mode,
      { positions: row.positions }
    ])) as Partial<Record<'faction' | 'free', { positions: GraphPositions }>>

    return workGraphSchema.parse({
      schemaVersion: 2,
      work: {
        id: snapshot.workId,
        slug: snapshot.slug,
        title: snapshot.title,
        unitType: snapshot.unitType,
        totalUnits: snapshot.totalUnits
      },
      revision: {
        id: snapshot.revisionId,
        version: snapshot.revisionVersion
      },
      factions: factionRows.map(row => ({
        key: row.stableKey,
        name: row.name,
        ...(row.description === null ? {} : { description: row.description }),
        order: row.sortOrder
      })),
      characters: characterRows.map(row => ({
        key: row.stableKey,
        name: row.name,
        aliases: row.aliases,
        summary: row.summary,
        ...(row.avatarUrl === null ? {} : { avatarUrl: row.avatarUrl }),
        ...(row.factionKey === null ? {} : { factionKey: row.factionKey }),
        importance: row.importance,
        introducedAt: row.introducedAt,
        revealedAt: row.revealedAt
      })),
      relationships: relationshipRows.map(row => ({
        key: row.stableKey,
        sourceKey: row.sourceKey,
        targetKey: row.targetKey,
        type: row.type,
        label: row.label,
        directed: row.directed,
        strength: row.strength,
        activeFrom: row.activeFrom,
        ...(row.activeTo === null ? {} : { activeTo: row.activeTo }),
        revealedAt: row.revealedAt,
        ...(row.summary === null ? {} : { summary: row.summary })
      })),
      layouts: mappedLayouts
    })
  }

  return { getPublishedGraphBySlug, listPublishedWorks }
}

export function getPublishedGraphBySlug(slug: string): Promise<WorkGraphDTO | null> {
  return createPublicWorkRepository(getDatabase()).getPublishedGraphBySlug(slug)
}

export function listPublishedWorks(): Promise<readonly PublishedWorkSummaryDTO[]> {
  return createPublicWorkRepository(getDatabase()).listPublishedWorks()
}
