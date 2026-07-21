import { and, eq } from 'drizzle-orm'

import { getDatabase, type Database } from '../../database/client'
import { workRevisions, works } from '../../database/schema'
import {
  ContentVersionConflictError,
  createEmptyManagedWork,
  ImmutableRevisionError,
  loadManagedRevisionSnapshot,
  RevisionNotFoundError
} from './revision.repository'
import {
  workCreateSchema,
  type PublishIssue,
  type RevisionValidationResult,
  type WorkCreate
} from './revision.schema'
import { validateRevisionData } from './revision-validation'

export {
  ContentVersionConflictError,
  ImmutableRevisionError,
  RevisionNotFoundError
}

export function createManagedWork(db: Database, input: WorkCreate) {
  return createEmptyManagedWork(db, workCreateSchema.parse(input))
}

export function createManagedWorkWithApplicationDatabase(input: WorkCreate) {
  return createManagedWork(getDatabase(), input)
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
      updatedAt: publishedAt
    }).where(eq(works.id, work.id))

    if (!published) throw new RevisionNotFoundError()
    return published
  })
}
