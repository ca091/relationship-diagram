import { and, asc, desc, eq, sql } from 'drizzle-orm'

import type { Database } from '../../database/client'
import {
  characters,
  evidenceLinks,
  factions,
  graphLayouts,
  relationships,
  sources,
  workRevisions,
  works,
  type GraphPositions
} from '../../database/schema'
import type { NormalizedImportSnapshot } from '../import/import-normalizer'
import type { ComparableRevision } from './revision-diff'
import type { WorkCreate } from './revision.schema'

export class RevisionNotFoundError extends Error {
  constructor() {
    super('Revision not found')
    this.name = 'RevisionNotFoundError'
  }
}

export class ImmutableRevisionError extends Error {
  constructor() {
    super('Published and archived revisions are immutable')
    this.name = 'ImmutableRevisionError'
  }
}

export class ContentVersionConflictError extends Error {
  constructor() {
    super('Revision content version is stale')
    this.name = 'ContentVersionConflictError'
  }
}

export class WorkNotPublishedError extends Error {
  constructor() {
    super('A published revision is required before creating the next version')
    this.name = 'WorkNotPublishedError'
  }
}

export class ActiveRevisionExistsError extends Error {
  constructor() {
    super('The work already has an active revision')
    this.name = 'ActiveRevisionExistsError'
  }
}

export interface ManagedRevisionSnapshot extends ComparableRevision {
  workId: string
  work: {
    slug: string
    title: string
    originalTitle?: string
    description?: string
    year?: number
    coverUrl?: string
    unitType: 'episode' | 'chapter'
    totalUnits: number
  }
  revision: {
    id: string
    workId: string
    version: number
    status: 'draft' | 'review' | 'published' | 'archived'
    baseRevisionId: string | null
    contentVersion: number
  }
  factions: readonly {
    stableKey: string
    name: string
    description?: string
    order: number
    origin: 'manual' | 'ai'
    reviewStatus: 'confirmed' | 'needs_review' | 'rejected'
  }[]
  characters: readonly {
    stableKey: string
    name: string
    aliases: string[]
    summary: string
    avatarUrl?: string
    factionKey?: string
    importance: number
    introducedAt: number
    revealedAt: number
    order: number
    origin: 'manual' | 'ai'
    reviewStatus: 'confirmed' | 'needs_review' | 'rejected'
  }[]
  relationships: readonly {
    stableKey: string
    sourceKey: string
    targetKey: string
    type: 'family' | 'romance' | 'friend' | 'enemy' | 'mentor' | 'loyalty' | 'control' | 'other'
    label: string
    directed: boolean
    strength: number
    activeFrom: number
    activeTo?: number
    revealedAt: number
    summary?: string
    order: number
    origin: 'manual' | 'ai'
    reviewStatus: 'confirmed' | 'needs_review' | 'rejected'
  }[]
  sources: readonly {
    stableKey: string
    url: string
    title: string
    domain: string
    retrievedAt: Date
    excerpt?: string
  }[]
  evidence: readonly {
    stableKey: string
    targetKind: 'character' | 'relationship'
    targetKey: string
    sourceKey: string
  }[]
  layouts: {
    faction?: { positions: GraphPositions }
    free?: { positions: GraphPositions }
  }
}

function optionalValue<T>(value: T | null): T | undefined {
  return value === null ? undefined : value
}

export async function createEmptyManagedWork(db: Database, input: WorkCreate) {
  return db.transaction(async (tx) => {
    const [work] = await tx.insert(works).values({
      slug: input.slug,
      title: input.title,
      originalTitle: input.originalTitle,
      description: input.description,
      year: input.year,
      coverUrl: input.coverUrl,
      unitType: input.unitType,
      totalUnits: input.totalUnits
    }).returning({ id: works.id })
    if (!work) throw new Error('Work insert did not return a row')

    const [revision] = await tx.insert(workRevisions).values({
      workId: work.id,
      version: 1,
      status: 'draft',
      baseRevisionId: null,
      slug: input.slug,
      title: input.title,
      originalTitle: input.originalTitle,
      description: input.description,
      year: input.year,
      coverUrl: input.coverUrl,
      unitType: input.unitType,
      totalUnits: input.totalUnits
    }).returning({
      id: workRevisions.id,
      version: workRevisions.version,
      contentVersion: workRevisions.contentVersion
    })
    if (!revision) throw new Error('Revision insert did not return a row')

    return {
      workId: work.id,
      revisionId: revision.id,
      version: revision.version,
      contentVersion: revision.contentVersion
    }
  })
}

export async function loadManagedRevisionSnapshot(
  db: Pick<Database, 'select'>,
  workId: string,
  revisionId: string
): Promise<ManagedRevisionSnapshot> {
  const [header] = await db.select({
    workId: works.id,
    slug: workRevisions.slug,
    title: workRevisions.title,
    originalTitle: workRevisions.originalTitle,
    description: workRevisions.description,
    year: workRevisions.year,
    coverUrl: workRevisions.coverUrl,
    unitType: workRevisions.unitType,
    totalUnits: workRevisions.totalUnits,
    revisionId: workRevisions.id,
    revisionWorkId: workRevisions.workId,
    version: workRevisions.version,
    status: workRevisions.status,
    baseRevisionId: workRevisions.baseRevisionId,
    contentVersion: workRevisions.contentVersion
  })
    .from(workRevisions)
    .innerJoin(works, eq(works.id, workRevisions.workId))
    .where(and(eq(works.id, workId), eq(workRevisions.id, revisionId)))
    .limit(1)

  if (!header) throw new RevisionNotFoundError()

  const [factionRows, characterRows, relationshipRows, sourceRows, evidenceRows, layoutRows] = await Promise.all([
    db.select().from(factions)
      .where(eq(factions.revisionId, revisionId))
      .orderBy(asc(factions.sortOrder), asc(factions.stableKey)),
    db.select().from(characters)
      .where(eq(characters.revisionId, revisionId))
      .orderBy(asc(characters.sortOrder), asc(characters.stableKey)),
    db.select().from(relationships)
      .where(eq(relationships.revisionId, revisionId))
      .orderBy(asc(relationships.sortOrder), asc(relationships.stableKey)),
    db.select().from(sources)
      .where(eq(sources.revisionId, revisionId))
      .orderBy(asc(sources.stableKey)),
    db.select({
      targetKind: evidenceLinks.targetKind,
      targetKey: evidenceLinks.targetKey,
      sourceKey: sources.stableKey
    })
      .from(evidenceLinks)
      .innerJoin(sources, eq(sources.id, evidenceLinks.sourceId))
      .where(eq(evidenceLinks.revisionId, revisionId))
      .orderBy(asc(evidenceLinks.targetKind), asc(evidenceLinks.targetKey), asc(sources.stableKey)),
    db.select().from(graphLayouts).where(eq(graphLayouts.revisionId, revisionId))
  ])

  const layouts = Object.fromEntries(layoutRows.map(row => [row.mode, { positions: row.positions }])) as {
    faction?: { positions: GraphPositions }
    free?: { positions: GraphPositions }
  }

  return {
    workId: header.workId,
    work: {
      slug: header.slug,
      title: header.title,
      originalTitle: optionalValue(header.originalTitle),
      description: optionalValue(header.description),
      year: optionalValue(header.year),
      coverUrl: optionalValue(header.coverUrl),
      unitType: header.unitType,
      totalUnits: header.totalUnits
    },
    revision: {
      id: header.revisionId,
      workId: header.revisionWorkId,
      version: header.version,
      status: header.status,
      baseRevisionId: header.baseRevisionId,
      contentVersion: header.contentVersion
    },
    factions: factionRows.map(row => ({
      stableKey: row.stableKey,
      name: row.name,
      description: optionalValue(row.description),
      order: row.sortOrder,
      origin: row.origin,
      reviewStatus: row.reviewStatus
    })),
    characters: characterRows.map(row => ({
      stableKey: row.stableKey,
      name: row.name,
      aliases: row.aliases,
      summary: row.summary,
      avatarUrl: optionalValue(row.avatarUrl),
      factionKey: optionalValue(row.factionKey),
      importance: row.importance,
      introducedAt: row.introducedAt,
      revealedAt: row.revealedAt,
      order: row.sortOrder,
      origin: row.origin,
      reviewStatus: row.reviewStatus
    })),
    relationships: relationshipRows.map(row => ({
      stableKey: row.stableKey,
      sourceKey: row.sourceKey,
      targetKey: row.targetKey,
      type: row.type,
      label: row.label,
      directed: row.directed,
      strength: row.strength,
      activeFrom: row.activeFrom,
      activeTo: optionalValue(row.activeTo),
      revealedAt: row.revealedAt,
      summary: optionalValue(row.summary),
      order: row.sortOrder,
      origin: row.origin,
      reviewStatus: row.reviewStatus
    })),
    sources: sourceRows.map(row => ({
      stableKey: row.stableKey,
      url: row.url,
      title: row.title,
      domain: row.domain,
      retrievedAt: row.retrievedAt,
      excerpt: optionalValue(row.excerpt)
    })),
    evidence: evidenceRows.map(row => ({
      stableKey: `${row.targetKind}:${row.targetKey}:${row.sourceKey}`,
      ...row
    })),
    layouts
  }
}

export async function replaceManagedRevision(
  db: Database,
  input: {
    workId: string
    revisionId: string
    contentVersion: number
    snapshot: NormalizedImportSnapshot
  }
): Promise<{ contentVersion: number }> {
  return db.transaction(async (tx) => {
    const [revision] = await tx.select()
      .from(workRevisions)
      .where(and(
        eq(workRevisions.id, input.revisionId),
        eq(workRevisions.workId, input.workId)
      ))
      .for('update')
      .limit(1)

    if (!revision) throw new RevisionNotFoundError()
    if (revision.status !== 'draft' && revision.status !== 'review') throw new ImmutableRevisionError()
    if (revision.contentVersion !== input.contentVersion) throw new ContentVersionConflictError()

    await tx.delete(evidenceLinks).where(eq(evidenceLinks.revisionId, input.revisionId))
    await tx.delete(sources).where(eq(sources.revisionId, input.revisionId))
    await tx.delete(graphLayouts).where(eq(graphLayouts.revisionId, input.revisionId))
    await tx.delete(relationships).where(eq(relationships.revisionId, input.revisionId))
    await tx.delete(characters).where(eq(characters.revisionId, input.revisionId))
    await tx.delete(factions).where(eq(factions.revisionId, input.revisionId))

    const snapshot = input.snapshot
    await tx.update(workRevisions).set({
      slug: snapshot.work.slug,
      title: snapshot.work.title,
      originalTitle: snapshot.work.originalTitle ?? null,
      description: snapshot.work.description ?? null,
      year: snapshot.work.year ?? null,
      coverUrl: snapshot.work.coverUrl ?? null,
      unitType: snapshot.work.unitType,
      totalUnits: snapshot.work.totalUnits,
      updatedAt: new Date()
    }).where(eq(workRevisions.id, input.revisionId))

    if (snapshot.factions.length > 0) {
      await tx.insert(factions).values(snapshot.factions.map(item => ({
        revisionId: input.revisionId,
        stableKey: item.key,
        name: item.name,
        description: item.description,
        sortOrder: item.order,
        origin: item.origin,
        reviewStatus: item.reviewStatus
      })))
    }
    if (snapshot.characters.length > 0) {
      await tx.insert(characters).values(snapshot.characters.map(item => ({
        revisionId: input.revisionId,
        stableKey: item.key,
        name: item.name,
        aliases: item.aliases,
        summary: item.summary,
        avatarUrl: item.avatarUrl,
        factionKey: item.factionKey,
        importance: item.importance,
        introducedAt: item.introducedAt,
        revealedAt: item.revealedAt,
        sortOrder: item.order,
        origin: item.origin,
        reviewStatus: item.reviewStatus
      })))
    }
    if (snapshot.relationships.length > 0) {
      await tx.insert(relationships).values(snapshot.relationships.map(item => ({
        revisionId: input.revisionId,
        stableKey: item.key,
        sourceKey: item.sourceKey,
        targetKey: item.targetKey,
        type: item.type,
        label: item.label,
        directed: item.directed,
        strength: item.strength,
        activeFrom: item.activeFrom,
        activeTo: item.activeTo,
        revealedAt: item.revealedAt,
        summary: item.summary,
        sortOrder: item.order,
        origin: item.origin,
        reviewStatus: item.reviewStatus
      })))
    }

    const sourceRows = snapshot.sources.length === 0
      ? []
      : await tx.insert(sources).values(snapshot.sources.map(item => ({
          revisionId: input.revisionId,
          stableKey: item.key,
          url: item.url,
          title: item.title,
          domain: item.domain,
          retrievedAt: item.retrievedAt,
          excerpt: item.excerpt
        }))).returning({ id: sources.id, stableKey: sources.stableKey })
    const sourceIds = new Map(sourceRows.map(row => [row.stableKey, row.id]))

    if (snapshot.evidence.length > 0) {
      await tx.insert(evidenceLinks).values(snapshot.evidence.map((item) => {
        const sourceId = sourceIds.get(item.sourceKey)
        if (!sourceId) throw new Error(`Missing normalized source: ${item.sourceKey}`)
        return {
          revisionId: input.revisionId,
          targetKind: item.targetKind,
          targetKey: item.targetKey,
          sourceId
        }
      }))
    }

    await tx.insert(graphLayouts).values((['faction', 'free'] as const).map(mode => ({
      revisionId: input.revisionId,
      mode,
      positions: snapshot.layouts[mode].positions
    })))

    const [updated] = await tx.update(workRevisions).set({
      contentVersion: sql`${workRevisions.contentVersion} + 1`,
      updatedAt: new Date()
    }).where(eq(workRevisions.id, input.revisionId)).returning({
      contentVersion: workRevisions.contentVersion
    })
    if (!updated) throw new RevisionNotFoundError()
    return updated
  })
}

export async function clonePublishedManagedRevision(
  db: Database,
  input: { workId: string }
): Promise<{
  workId: string
  revisionId: string
  version: number
  contentVersion: number
  baseRevisionId: string
}> {
  return db.transaction(async (tx) => {
    const [work] = await tx.select().from(works)
      .where(eq(works.id, input.workId))
      .for('update')
      .limit(1)
    if (!work) throw new RevisionNotFoundError()
    if (!work.currentPublishedRevisionId) throw new WorkNotPublishedError()

    const [active] = await tx.select({ id: workRevisions.id })
      .from(workRevisions)
      .where(and(
        eq(workRevisions.workId, input.workId),
        sql`${workRevisions.status} in ('draft', 'review')`
      ))
      .limit(1)
    if (active) throw new ActiveRevisionExistsError()

    const base = await loadManagedRevisionSnapshot(
      tx,
      input.workId,
      work.currentPublishedRevisionId
    )
    if (base.revision.status !== 'published') throw new WorkNotPublishedError()

    const [latest] = await tx.select({ version: workRevisions.version })
      .from(workRevisions)
      .where(eq(workRevisions.workId, input.workId))
      .orderBy(desc(workRevisions.version))
      .limit(1)
    const version = (latest?.version ?? 0) + 1
    const [revision] = await tx.insert(workRevisions).values({
      workId: input.workId,
      version,
      status: 'draft',
      baseRevisionId: base.revision.id,
      slug: base.work.slug,
      title: base.work.title,
      originalTitle: base.work.originalTitle,
      description: base.work.description,
      year: base.work.year,
      coverUrl: base.work.coverUrl,
      unitType: base.work.unitType,
      totalUnits: base.work.totalUnits
    }).returning({
      id: workRevisions.id,
      contentVersion: workRevisions.contentVersion
    })
    if (!revision) throw new Error('Revision clone did not return a row')

    if (base.factions.length > 0) {
      await tx.insert(factions).values(base.factions.map(item => ({
        revisionId: revision.id,
        stableKey: item.stableKey,
        name: item.name,
        description: item.description,
        sortOrder: item.order,
        origin: item.origin,
        reviewStatus: item.reviewStatus
      })))
    }
    if (base.characters.length > 0) {
      await tx.insert(characters).values(base.characters.map(item => ({
        revisionId: revision.id,
        stableKey: item.stableKey,
        name: item.name,
        aliases: item.aliases,
        summary: item.summary,
        avatarUrl: item.avatarUrl,
        factionKey: item.factionKey,
        importance: item.importance,
        introducedAt: item.introducedAt,
        revealedAt: item.revealedAt,
        sortOrder: item.order,
        origin: item.origin,
        reviewStatus: item.reviewStatus
      })))
    }
    if (base.relationships.length > 0) {
      await tx.insert(relationships).values(base.relationships.map(item => ({
        revisionId: revision.id,
        stableKey: item.stableKey,
        sourceKey: item.sourceKey,
        targetKey: item.targetKey,
        type: item.type,
        label: item.label,
        directed: item.directed,
        strength: item.strength,
        activeFrom: item.activeFrom,
        activeTo: item.activeTo,
        revealedAt: item.revealedAt,
        summary: item.summary,
        sortOrder: item.order,
        origin: item.origin,
        reviewStatus: item.reviewStatus
      })))
    }

    const clonedSources = base.sources.length === 0
      ? []
      : await tx.insert(sources).values(base.sources.map(item => ({
          revisionId: revision.id,
          stableKey: item.stableKey,
          url: item.url,
          title: item.title,
          domain: item.domain,
          retrievedAt: item.retrievedAt,
          excerpt: item.excerpt
        }))).returning({ id: sources.id, stableKey: sources.stableKey })
    const sourceIds = new Map(clonedSources.map(item => [item.stableKey, item.id]))
    if (base.evidence.length > 0) {
      await tx.insert(evidenceLinks).values(base.evidence.map((item) => {
        const sourceId = sourceIds.get(item.sourceKey)
        if (!sourceId) throw new Error(`Missing cloned source: ${item.sourceKey}`)
        return {
          revisionId: revision.id,
          targetKind: item.targetKind,
          targetKey: item.targetKey,
          sourceId
        }
      }))
    }
    const layoutValues = (['faction', 'free'] as const)
      .flatMap(mode => base.layouts[mode]
        ? [{ revisionId: revision.id, mode, positions: base.layouts[mode].positions }]
        : [])
    if (layoutValues.length > 0) await tx.insert(graphLayouts).values(layoutValues)

    return {
      workId: input.workId,
      revisionId: revision.id,
      version,
      contentVersion: revision.contentVersion,
      baseRevisionId: base.revision.id
    }
  })
}
