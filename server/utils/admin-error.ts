import { createError } from 'h3'
import { ZodError } from 'zod'

import { ImportValidationError } from '../features/import/import.schema'
import { ImportPreviewMismatchError } from '../features/import/import.service'
import {
  ActiveRevisionExistsError,
  BaseRevisionConflictError,
  ContentVersionConflictError,
  ImmutableRevisionError,
  InvalidRevisionTransitionError,
  RevisionNotFoundError,
  RevisionNotPublishableError,
  UnacknowledgedWarningsError,
  WorkNotPublishedError
} from '../features/revisions/revision.service'

function httpError(error: unknown) {
  return error && typeof error === 'object' && 'statusCode' in error
    && typeof error.statusCode === 'number'
}

export function toAdminHttpError(error: unknown) {
  if (httpError(error)) return error
  if (error instanceof ZodError) {
    return createError({
      statusCode: 400,
      statusMessage: 'Invalid request',
      data: { code: 'invalid_request', issues: error.issues }
    })
  }
  if (error instanceof RevisionNotFoundError) {
    return createError({ statusCode: 404, statusMessage: 'Managed revision not found' })
  }
  if (error instanceof ContentVersionConflictError) {
    return createError({
      statusCode: 409,
      statusMessage: 'Revision content changed',
      data: { code: 'content_version_conflict' }
    })
  }
  if (error instanceof BaseRevisionConflictError) {
    return createError({
      statusCode: 409,
      statusMessage: 'Published base changed',
      data: { code: 'base_revision_conflict' }
    })
  }
  if (error instanceof ImmutableRevisionError) {
    return createError({
      statusCode: 409,
      statusMessage: 'Revision is immutable',
      data: { code: 'immutable_revision' }
    })
  }
  if (error instanceof InvalidRevisionTransitionError) {
    return createError({
      statusCode: 409,
      statusMessage: 'Revision status conflict',
      data: { code: 'invalid_revision_transition' }
    })
  }
  if (error instanceof ActiveRevisionExistsError) {
    return createError({
      statusCode: 409,
      statusMessage: 'An active revision already exists',
      data: { code: 'active_revision_exists' }
    })
  }
  if (error instanceof WorkNotPublishedError) {
    return createError({
      statusCode: 409,
      statusMessage: 'A published revision is required',
      data: { code: 'work_not_published' }
    })
  }
  if (error instanceof ImportPreviewMismatchError) {
    return createError({
      statusCode: 409,
      statusMessage: 'Import preview changed',
      data: { code: 'import_preview_mismatch' }
    })
  }
  if (error instanceof ImportValidationError) {
    const issues = error.cause instanceof ZodError ? error.cause.issues : undefined
    return createError({
      statusCode: 422,
      statusMessage: 'Import validation failed',
      data: { code: 'import_validation_failed', ...(issues ? { issues } : {}) }
    })
  }
  if (error instanceof RevisionNotPublishableError) {
    return createError({
      statusCode: 422,
      statusMessage: 'Revision is not publishable',
      data: {
        code: 'revision_not_publishable',
        contentVersion: error.validation.contentVersion,
        issues: error.validation.issues
      }
    })
  }
  if (error instanceof UnacknowledgedWarningsError) {
    return createError({
      statusCode: 422,
      statusMessage: 'Publish warnings are not acknowledged',
      data: { code: 'warnings_not_acknowledged', warningIds: error.warningIds }
    })
  }
  if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
    return createError({
      statusCode: 409,
      statusMessage: 'Managed resource conflict',
      data: { code: 'resource_conflict' }
    })
  }

  return createError({ statusCode: 500, statusMessage: 'Internal Server Error' })
}
