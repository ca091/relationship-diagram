import {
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
