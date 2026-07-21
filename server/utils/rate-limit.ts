import { lt, sql } from 'drizzle-orm'

import { getDatabase } from '../database/client'
import { rateLimitBuckets } from '../database/schema'

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export interface ConsumeRateLimitOptions {
  key: string
  limit: number
  now?: Date
  windowSeconds: number
}

export const RATE_LIMIT_BUCKET_RETENTION_SECONDS = 24 * 60 * 60

function requirePositiveInteger(value: number, name: string) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive integer`)
  }
}

export async function consumeRateLimit({
  key,
  limit,
  now = new Date(),
  windowSeconds
}: ConsumeRateLimitOptions): Promise<RateLimitResult> {
  if (!key || key.length > 255) throw new TypeError('key must contain 1 to 255 characters')
  requirePositiveInteger(limit, 'limit')
  requirePositiveInteger(windowSeconds, 'windowSeconds')

  const windowMilliseconds = windowSeconds * 1000
  const windowStart = new Date(Math.floor(now.getTime() / windowMilliseconds) * windowMilliseconds)
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowStart.getTime() + windowMilliseconds - now.getTime()) / 1000)
  )

  const database = getDatabase()
  const retentionCutoff = new Date(
    now.getTime() - RATE_LIMIT_BUCKET_RETENTION_SECONDS * 1000
  )

  await database.delete(rateLimitBuckets)
    .where(lt(rateLimitBuckets.windowStart, retentionCutoff))

  const [bucket] = await database.insert(rateLimitBuckets)
    .values({ bucketKey: key, windowStart, requestCount: 1 })
    .onConflictDoUpdate({
      target: [rateLimitBuckets.bucketKey, rateLimitBuckets.windowStart],
      set: { requestCount: sql`${rateLimitBuckets.requestCount} + 1` },
      setWhere: sql`${rateLimitBuckets.requestCount} < ${limit}`
    })
    .returning({ requestCount: rateLimitBuckets.requestCount })

  if (!bucket) {
    return { allowed: false, remaining: 0, retryAfterSeconds }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.requestCount),
    retryAfterSeconds
  }
}
