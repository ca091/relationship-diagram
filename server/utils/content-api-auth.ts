import { createHash, timingSafeEqual } from 'node:crypto'

import {
  createError,
  getRequestHeader,
  setResponseHeader,
  type H3Event
} from 'h3'

export type ContentApiEnvironment = Readonly<Record<string, string | undefined>>

export function setContentNoStore(event: H3Event): void {
  setResponseHeader(event, 'Cache-Control', 'no-store')
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest()
}

export function requireContentApiKey(
  event: H3Event,
  environment: ContentApiEnvironment = process.env
): void {
  setContentNoStore(event)

  const expected = environment.RELATIONSHIP_API_KEY
  if (!expected) {
    throw createError({ statusCode: 503, statusMessage: 'Content API key is not configured' })
  }

  const authorization = getRequestHeader(event, 'authorization')
  const match = authorization?.match(/^Bearer ([^\s]+)$/)
  const received = match?.[1]
  if (!received || !timingSafeEqual(digest(expected), digest(received))) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid content API key' })
  }
}
