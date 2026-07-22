import {
  createError,
  getRequestHeader,
  getRouterParam,
  isError,
  readRawBody,
  setResponseHeader,
  type H3Error,
  type H3Event
} from 'h3'
import { ZodError } from 'zod'

import {
  parseWorkSnapshotJson,
  type WorkSnapshotInput
} from '../../app/features/graph/work-snapshot.schema'
import {
  ContentDeleteConfirmationError,
  ContentNotFoundError,
  ContentPreconditionError,
  ContentSlugConflictError
} from '../features/content/content.errors'

const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const SNAPSHOT_ETAG_PATTERN = new RegExp(`^"revision-(${UUID_PATTERN})"$`)
const WORK_ID_PATTERN = new RegExp(`^${UUID_PATTERN}$`)

export async function readSnapshotBody(event: H3Event): Promise<WorkSnapshotInput> {
  const rawBody = await readRawBody(event)
  if (rawBody === undefined) {
    throw createError({ statusCode: 422, statusMessage: 'Work snapshot body is required' })
  }

  try {
    return parseWorkSnapshotJson(rawBody)
  } catch (error) {
    throw toContentHttpError(error)
  }
}

export function requireExactSnapshotId(event: H3Event): string {
  const ifMatch = getRequestHeader(event, 'if-match')
  const match = ifMatch?.match(SNAPSHOT_ETAG_PATTERN)
  if (!match?.[1]) {
    throw createError({ statusCode: 412, statusMessage: 'Exact current snapshot ETag is required' })
  }
  return match[1]
}

export function requireConfirmedSlug(event: H3Event): string {
  const slug = getRequestHeader(event, 'x-confirm-work-slug')
  if (!slug) {
    throw createError({ statusCode: 409, statusMessage: 'Exact work slug confirmation is required' })
  }
  return slug
}

export function requireContentWorkId(event: H3Event): string {
  const workId = getRouterParam(event, 'id')
  if (!workId || !WORK_ID_PATTERN.test(workId)) {
    throw createError({ statusCode: 404, statusMessage: 'Content work not found' })
  }
  return workId
}

export function requireContentVersion(event: H3Event): number {
  const rawVersion = getRouterParam(event, 'version')
  const version = Number(rawVersion)
  if (!rawVersion || !Number.isSafeInteger(version) || version < 1) {
    throw createError({ statusCode: 404, statusMessage: 'Content snapshot not found' })
  }
  return version
}

export function setSnapshotEtag(event: H3Event, snapshotId: string): void {
  setResponseHeader(event, 'ETag', `"revision-${snapshotId}"`)
}

export function toContentHttpError(error: unknown): H3Error {
  if (isError(error)) return error
  if (error instanceof ContentNotFoundError) {
    return createError({ statusCode: 404, statusMessage: error.message })
  }
  if (error instanceof ContentSlugConflictError || error instanceof ContentDeleteConfirmationError) {
    return createError({ statusCode: 409, statusMessage: error.message })
  }
  if (error instanceof ContentPreconditionError) {
    return createError({ statusCode: 412, statusMessage: error.message })
  }
  if (error instanceof ZodError) {
    return createError({
      statusCode: 422,
      statusMessage: 'Work snapshot validation failed',
      data: { issues: error.issues }
    })
  }
  if (error instanceof Error && error.message.includes('1 MiB')) {
    return createError({ statusCode: 413, statusMessage: error.message })
  }
  if (error instanceof Error && error.message.startsWith('Work snapshot JSON')) {
    return createError({ statusCode: 422, statusMessage: error.message })
  }
  return createError({ statusCode: 500, statusMessage: 'Content operation failed', cause: error })
}
