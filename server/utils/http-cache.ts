import {
  createError,
  getRequestHeader,
  sendNoContent,
  setResponseHeader,
  type H3Event
} from 'h3'

export const PUBLIC_CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300'

export function createRevisionEtag(revisionId: string): string {
  return `"revision-${revisionId}"`
}

export function setPublicCacheHeaders(event: H3Event): void {
  setResponseHeader(event, 'Cache-Control', PUBLIC_CACHE_CONTROL)
}

export function matchesStrongRevisionEtag(ifMatch: string, revisionId: string): boolean {
  const etag = createRevisionEtag(revisionId)
  return ifMatch.split(',').some((candidate) => {
    const validator = candidate.trim()
    return validator === '*' || validator === etag
  })
}

export function enforceRevisionPrecondition(event: H3Event, revisionId: string): void {
  const ifMatch = getRequestHeader(event, 'if-match')
  if (!ifMatch || matchesStrongRevisionEtag(ifMatch, revisionId)) return

  throw createError({ statusCode: 412, statusMessage: 'Published revision changed' })
}

function normalizeWeakEtag(etag: string): string {
  return etag.trim().replace(/^W\//, '')
}

export function applyRevisionCache(event: H3Event, revisionId: string): boolean {
  const etag = createRevisionEtag(revisionId)
  setPublicCacheHeaders(event)
  setResponseHeader(event, 'ETag', etag)

  const ifNoneMatch = getRequestHeader(event, 'if-none-match')
  const matches = ifNoneMatch?.split(',').some(candidate => (
    candidate.trim() === '*' || normalizeWeakEtag(candidate) === etag
  )) ?? false

  if (matches) sendNoContent(event, 304)
  return matches
}
