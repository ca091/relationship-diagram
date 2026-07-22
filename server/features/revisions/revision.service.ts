import { and, asc, desc, eq, lt } from 'drizzle-orm'

import { getDatabase, type Database } from '../../database/client'
import { workRevisions, works } from '../../database/schema'
import {
  ActiveRevisionExistsError,
  clonePublishedManagedRevision,
  ContentVersionConflictError,
  createEmptyManagedWork,
  ImmutableRevisionError,
  loadManagedRevisionSnapshot,
  RevisionNotFoundError,
  WorkNotPublishedError
} from './revision.repository'
import {
  workCreateSchema,
  type PublishIssue,
  type RevisionValidationResult,
  type WorkCreate
} from './revision.schema'
import { validateRevisionData } from './revision-validation'
import { diffRevisions } from './revision-diff'

export {
  ActiveRevisionExistsError,
  ContentVersionConflictError,
  ImmutableRevisionError,
  RevisionNotFoundError,
  WorkNotPublishedError
}

export function createManagedWork(db: Database, input: WorkCreate) {
  return createEmptyManagedWork(db, workCreateSchema.parse(input))
}

export function createManagedWorkWithApplicationDatabase(input: WorkCreate) {
  return createManagedWork(getDatabase(), input)
}

export function createNextManagedRevision(db: Database, input: { workId: string }) {
  return clonePublishedManagedRevision(db, input)
}

export function createNextManagedRevisionWithApplicationDatabase(input: { workId: string }) {
  return createNextManagedRevision(getDatabase(), input)
}

export async function listManagedWorks(db: Database) {
  const rows = await db.select({
    id: works.id,
    slug: works.slug,
    title: works.title,
    unitType: works.unitType,
    totalUnits: works.totalUnits,
    currentPublishedRevisionId: works.currentPublishedRevisionId,
    updatedAt: works.updatedAt,
    revisionId: workRevisions.id,
    version: workRevisions.version,
    status: workRevisions.status,
    revisionUpdatedAt: workRevisions.updatedAt
  }).from(works)
    .leftJoin(workRevisions, eq(workRevisions.workId, works.id))
    .orderBy(desc(works.updatedAt), asc(workRevisions.version))

  const grouped = new Map<string, {
    id: string
    slug: string
    title: string
    unitType: 'episode' | 'chapter'
    totalUnits: number
    updatedAt: Date
    currentPublished?: { id: string, version: number }
    activeRevision?: { id: string, version: number, status: 'draft' | 'review', updatedAt: Date }
    history: { id: string, version: number, status: 'published' | 'archived' }[]
  }>()

  for (const row of rows) {
    const item = grouped.get(row.id) ?? {
      id: row.id,
      slug: row.slug,
      title: row.title,
      unitType: row.unitType,
      totalUnits: row.totalUnits,
      updatedAt: row.updatedAt,
      history: []
    }
    if (row.revisionId && row.version && row.status && row.revisionUpdatedAt) {
      if (row.revisionId === row.currentPublishedRevisionId && row.status === 'published') {
        item.currentPublished = { id: row.revisionId, version: row.version }
      } else if (row.status === 'draft' || row.status === 'review') {
        item.activeRevision = {
          id: row.revisionId,
          version: row.version,
          status: row.status,
          updatedAt: row.revisionUpdatedAt
        }
      } else {
        item.history.push({ id: row.revisionId, version: row.version, status: row.status })
      }
    }
    grouped.set(row.id, item)
  }
  return [...grouped.values()]
}

export function listManagedWorksWithApplicationDatabase() {
  return listManagedWorks(getDatabase())
}

export function getManagedRevisionWithApplicationDatabase(input: {
  workId: string
  revisionId: string
}) {
  return loadManagedRevisionSnapshot(getDatabase(), input.workId, input.revisionId)
}

export async function listManagedRevisions(db: Database, input: { workId: string }) {
  const rows = await db.select({
    id: workRevisions.id,
    version: workRevisions.version,
    status: workRevisions.status,
    baseRevisionId: workRevisions.baseRevisionId,
    contentVersion: workRevisions.contentVersion,
    createdAt: workRevisions.createdAt,
    updatedAt: workRevisions.updatedAt,
    publishedAt: workRevisions.publishedAt,
    currentPublishedRevisionId: works.currentPublishedRevisionId
  }).from(workRevisions)
    .innerJoin(works, eq(works.id, workRevisions.workId))
    .where(eq(workRevisions.workId, input.workId))
    .orderBy(desc(workRevisions.version))
  if (rows.length === 0) throw new RevisionNotFoundError()
  return rows.map(row => ({
    id: row.id,
    version: row.version,
    status: row.status,
    baseRevisionId: row.baseRevisionId,
    contentVersion: row.contentVersion,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
    isCurrentPublished: row.id === row.currentPublishedRevisionId
  }))
}

export function listManagedRevisionsWithApplicationDatabase(input: { workId: string }) {
  return listManagedRevisions(getDatabase(), input)
}

export async function getManagedRevisionDiff(
  db: Database,
  input: { workId: string, revisionId: string }
) {
  const target = await loadManagedRevisionSnapshot(db, input.workId, input.revisionId)
  let baseRevisionId = target.revision.baseRevisionId
  if (!baseRevisionId) {
    const [predecessor] = await db.select({ id: workRevisions.id })
      .from(workRevisions)
      .where(and(
        eq(workRevisions.workId, input.workId),
        lt(workRevisions.version, target.revision.version)
      ))
      .orderBy(desc(workRevisions.version))
      .limit(1)
    baseRevisionId = predecessor?.id ?? null
  }
  const base = baseRevisionId
    ? await loadManagedRevisionSnapshot(db, input.workId, baseRevisionId)
    : {
        work: {},
        factions: [],
        characters: [],
        relationships: [],
        sources: [],
        evidence: [],
        layouts: {}
      }
  return {
    baseRevisionId,
    revisionId: target.revision.id,
    diff: diffRevisions(base, target)
  }
}

export function getManagedRevisionDiffWithApplicationDatabase(input: {
  workId: string
  revisionId: string
}) {
  return getManagedRevisionDiff(getDatabase(), input)
}

export class InvalidRevisionTransitionError extends Error {
  constructor() {
    super('Revision status transition is not allowed')
    this.name = 'InvalidRevisionTransitionError'
  }
}

export class BaseRevisionConflictError extends Error {
  constructor() {
    super('Revision base no longer matches the current published revision')
    this.name = 'BaseRevisionConflictError'
  }
}

export class RevisionNotPublishableError extends Error {
  constructor(readonly validation: RevisionValidationResult) {
    super('Revision has blocking validation issues')
    this.name = 'RevisionNotPublishableError'
  }
}

export class UnacknowledgedWarningsError extends Error {
  constructor(readonly warningIds: readonly string[]) {
    super('Every publish warning must be acknowledged')
    this.name = 'UnacknowledgedWarningsError'
  }
}

interface RevisionIdentity {
  workId: string
  revisionId: string
  contentVersion: number
}

function validationResult(
  revisionId: string,
  contentVersion: number,
  issues: PublishIssue[]
): RevisionValidationResult {
  return { revisionId, contentVersion, issues }
}

export async function validateManagedRevision(
  db: Pick<Database, 'select'>,
  input: RevisionIdentity
): Promise<RevisionValidationResult> {
  const snapshot = await loadManagedRevisionSnapshot(db, input.workId, input.revisionId)
  if (snapshot.revision.contentVersion !== input.contentVersion) {
    throw new ContentVersionConflictError()
  }
  return validationResult(
    snapshot.revision.id,
    snapshot.revision.contentVersion,
    validateRevisionData(snapshot)
  )
}

export async function submitManagedRevisionForReview(
  db: Database,
  input: RevisionIdentity
): Promise<RevisionValidationResult> {
  return db.transaction(async (tx) => {
    const [revision] = await tx.select().from(workRevisions).where(and(
      eq(workRevisions.id, input.revisionId),
      eq(workRevisions.workId, input.workId)
    )).for('update').limit(1)
    if (!revision) throw new RevisionNotFoundError()
    if (revision.status !== 'draft') throw new InvalidRevisionTransitionError()
    if (revision.contentVersion !== input.contentVersion) throw new ContentVersionConflictError()

    const result = await validateManagedRevision(tx, input)
    if (result.issues.some(issue => issue.severity === 'blocking')) {
      throw new RevisionNotPublishableError(result)
    }
    await tx.update(workRevisions).set({ status: 'review' })
      .where(eq(workRevisions.id, input.revisionId))
    return result
  })
}

export async function returnManagedRevisionToDraft(
  db: Database,
  input: RevisionIdentity
) {
  return db.transaction(async (tx) => {
    const [revision] = await tx.select().from(workRevisions).where(and(
      eq(workRevisions.id, input.revisionId),
      eq(workRevisions.workId, input.workId)
    )).for('update').limit(1)
    if (!revision) throw new RevisionNotFoundError()
    if (revision.status !== 'review') throw new InvalidRevisionTransitionError()
    if (revision.contentVersion !== input.contentVersion) throw new ContentVersionConflictError()
    const [updated] = await tx.update(workRevisions).set({ status: 'draft' })
      .where(eq(workRevisions.id, input.revisionId))
      .returning({
        revisionId: workRevisions.id,
        status: workRevisions.status,
        contentVersion: workRevisions.contentVersion
      })
    if (!updated) throw new RevisionNotFoundError()
    return updated
  })
}

export async function publishManagedRevision(
  db: Database,
  input: RevisionIdentity & { acknowledgedWarningIds: readonly string[] }
) {
  return db.transaction(async (tx) => {
    const [work] = await tx.select().from(works)
      .where(eq(works.id, input.workId))
      .for('update')
      .limit(1)
    const [revision] = await tx.select().from(workRevisions).where(and(
      eq(workRevisions.id, input.revisionId),
      eq(workRevisions.workId, input.workId)
    )).for('update').limit(1)
    if (!work || !revision) throw new RevisionNotFoundError()
    if (revision.status !== 'review') throw new InvalidRevisionTransitionError()
    if (revision.contentVersion !== input.contentVersion) throw new ContentVersionConflictError()
    if (revision.baseRevisionId !== work.currentPublishedRevisionId) {
      throw new BaseRevisionConflictError()
    }

    const result = await validateManagedRevision(tx, input)
    if (result.issues.some(item => item.severity === 'blocking')) {
      throw new RevisionNotPublishableError(result)
    }
    const warningIds = result.issues
      .filter(item => item.severity === 'warning')
      .map(item => item.id)
    const acknowledgements = new Set(input.acknowledgedWarningIds)
    const missingWarnings = warningIds.filter(id => !acknowledgements.has(id))
    if (missingWarnings.length > 0) throw new UnacknowledgedWarningsError(missingWarnings)

    if (work.currentPublishedRevisionId) {
      await tx.update(workRevisions).set({ status: 'archived' }).where(and(
        eq(workRevisions.id, work.currentPublishedRevisionId),
        eq(workRevisions.status, 'published')
      ))
    }
    const publishedAt = new Date()
    const [published] = await tx.update(workRevisions).set({
      status: 'published',
      publishedAt,
      updatedAt: publishedAt
    }).where(eq(workRevisions.id, revision.id)).returning({
      revisionId: workRevisions.id,
      version: workRevisions.version,
      status: workRevisions.status,
      publishedAt: workRevisions.publishedAt
    })
    await tx.update(works).set({
      currentPublishedRevisionId: revision.id,
      slug: revision.slug,
      title: revision.title,
      originalTitle: revision.originalTitle,
      description: revision.description,
      year: revision.year,
      coverUrl: revision.coverUrl,
      unitType: revision.unitType,
      totalUnits: revision.totalUnits,
      updatedAt: publishedAt
    }).where(eq(works.id, work.id))

    if (!published) throw new RevisionNotFoundError()
    return published
  })
}

export function validateManagedRevisionWithApplicationDatabase(input: RevisionIdentity) {
  return validateManagedRevision(getDatabase(), input)
}

export function submitManagedRevisionForReviewWithApplicationDatabase(input: RevisionIdentity) {
  return submitManagedRevisionForReview(getDatabase(), input)
}

export function returnManagedRevisionToDraftWithApplicationDatabase(input: RevisionIdentity) {
  return returnManagedRevisionToDraft(getDatabase(), input)
}

export function publishManagedRevisionWithApplicationDatabase(
  input: RevisionIdentity & { acknowledgedWarningIds: readonly string[] }
) {
  return publishManagedRevision(getDatabase(), input)
}
