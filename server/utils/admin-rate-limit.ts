import { createError, setResponseHeader, type H3Event } from 'h3'

import { consumeRateLimit } from './rate-limit'

const limits = {
  import: { limit: 30, windowSeconds: 60 },
  publish: { limit: 10, windowSeconds: 60 },
  validate: { limit: 30, windowSeconds: 60 }
} as const

export type AdminRateLimitAction = keyof typeof limits

export async function enforceAdminRateLimit(
  event: H3Event,
  administratorId: string,
  action: AdminRateLimitAction
): Promise<void> {
  const result = await consumeRateLimit({
    key: `admin:${administratorId}:${action}`,
    ...limits[action]
  })
  if (result.allowed) return

  setResponseHeader(event, 'Retry-After', result.retryAfterSeconds)
  throw createError({ statusCode: 429, statusMessage: 'Too Many Requests' })
}
