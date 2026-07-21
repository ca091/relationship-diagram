// @vitest-environment node

import { createServer, type Server } from 'node:http'

import { eq } from 'drizzle-orm'
import { createApp, defineEventHandler, type H3Event, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import authRateLimitMiddleware, {
  resolveRateLimitClientAddress
} from '../../server/middleware/auth-rate-limit'
import { closeDatabase, createDatabase } from '../../server/database/client'
import { rateLimitBuckets } from '../../server/database/schema'
import { consumeRateLimit } from '../../server/utils/rate-limit'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const databaseUrl = resolveTestDatabaseUrl()
const database = createDatabase(databaseUrl)
const testKey = 'test:rate-limit:atomic'

let server: Server | undefined
let baseUrl = ''

beforeAll(async () => {
  process.env.DATABASE_URL = databaseUrl
  process.env.BETTER_AUTH_SECRET = 'test-only-rate-limit-secret-at-least-32-characters'

  const app = createApp()
  app.use(authRateLimitMiddleware)
  app.use(defineEventHandler(() => ({ ok: true })))

  server = createServer(toNodeListener(app))
  await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind')
  baseUrl = `http://127.0.0.1:${address.port}`
})

beforeEach(async () => {
  process.env.AUTH_TRUST_X_FORWARDED_FOR = 'false'
  await database.db.delete(rateLimitBuckets)
})

afterAll(async () => {
  await database.db.delete(rateLimitBuckets)
  await closeDatabase()
  await database.close()
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close(error => error ? reject(error) : resolve())
    })
  }
})

describe('database-backed fixed-window rate limiting', () => {
  it('atomically admits no more than the configured limit under concurrency', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => consumeRateLimit({
      key: testKey,
      limit: 3,
      windowSeconds: 60
    })))

    const admitted = results.filter(result => result.allowed)
    const rejected = results.filter(result => !result.allowed)

    expect(admitted).toHaveLength(3)
    expect(rejected).toHaveLength(7)
    expect(admitted.map(result => result.remaining).sort()).toEqual([0, 1, 2])
    expect(rejected.every(result => result.remaining === 0)).toBe(true)
    expect(results.every(result => result.retryAfterSeconds > 0)).toBe(true)

    const [bucket] = await database.db.select().from(rateLimitBuckets)
      .where(eq(rateLimitBuckets.bucketKey, testKey))
    expect(bucket?.requestCount).toBe(3)
  })

  it('reports exhaustion and a bounded retry time', async () => {
    const first = await consumeRateLimit({ key: testKey, limit: 2, windowSeconds: 30 })
    const second = await consumeRateLimit({ key: testKey, limit: 2, windowSeconds: 30 })
    const exhausted = await consumeRateLimit({ key: testKey, limit: 2, windowSeconds: 30 })

    expect(first).toMatchObject({ allowed: true, remaining: 1 })
    expect(second).toMatchObject({ allowed: true, remaining: 0 })
    expect(exhausted).toMatchObject({ allowed: false, remaining: 0 })
    expect(exhausted.retryAfterSeconds).toBeGreaterThan(0)
    expect(exhausted.retryAfterSeconds).toBeLessThanOrEqual(30)
  })

  it('removes expired buckets without deleting a current window', async () => {
    const now = new Date('2026-07-21T08:30:45.000Z')
    const currentWindowStart = new Date('2026-07-21T08:30:00.000Z')

    await database.db.insert(rateLimitBuckets).values([
      {
        bucketKey: 'test:expired',
        windowStart: new Date('2026-07-19T08:29:00.000Z'),
        requestCount: 1
      },
      { bucketKey: 'test:current', windowStart: currentWindowStart, requestCount: 1 }
    ])

    await consumeRateLimit({ key: testKey, limit: 2, windowSeconds: 60, now })

    const buckets = await database.db.select().from(rateLimitBuckets)
    expect(buckets.map(bucket => bucket.bucketKey)).not.toContain('test:expired')
    expect(buckets.map(bucket => bucket.bucketKey)).toContain('test:current')
  })
})

describe('administrator sign-in middleware', () => {
  it('ignores a spoofed forwarded address unless trusted proxy mode is explicit', async () => {
    await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.10' }
    })
    await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.11' }
    })

    await expect(database.db.select().from(rateLimitBuckets)).resolves.toHaveLength(1)
  })

  it('uses the proxy-provided address only in explicit trusted mode', async () => {
    process.env.AUTH_TRUST_X_FORWARDED_FOR = 'true'

    await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.20' }
    })
    await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.21' }
    })

    await expect(database.db.select().from(rateLimitBuckets)).resolves.toHaveLength(2)
  })

  it('fails closed when the configured address source has no client IP', () => {
    const readRequestIP = vi.fn().mockReturnValue(undefined)

    expect(() => resolveRateLimitClientAddress(
      {} as H3Event,
      { AUTH_TRUST_X_FORWARDED_FOR: 'true' },
      readRequestIP
    )).toThrow(expect.objectContaining({ statusCode: 503 }))
  })

  it('uses a loopback bucket when Nuxt development has no socket client IP', () => {
    expect(resolveRateLimitClientAddress(
      {} as H3Event,
      { NODE_ENV: 'development' },
      vi.fn().mockReturnValue(undefined)
    )).toBe('127.0.0.1')
  })

  it('rejects invalid addresses and canonicalizes equivalent IPv6 forms', () => {
    const environment = { AUTH_TRUST_X_FORWARDED_FOR: 'true' }

    expect(() => resolveRateLimitClientAddress(
      {} as H3Event,
      environment,
      vi.fn().mockReturnValue('not-an-ip')
    )).toThrow(expect.objectContaining({ statusCode: 503 }))

    const expanded = resolveRateLimitClientAddress(
      {} as H3Event,
      environment,
      vi.fn().mockReturnValue('2001:0db8:0000:0000:0000:0000:0000:0001')
    )
    const compressed = resolveRateLimitClientAddress(
      {} as H3Event,
      environment,
      vi.fn().mockReturnValue('2001:db8::1')
    )
    expect(expanded).toBe(compressed)
  })

  it('keeps a hexadecimal IPv4-mapped address as canonical IPv6', () => {
    const address = resolveRateLimitClientAddress(
      {} as H3Event,
      { AUTH_TRUST_X_FORWARDED_FOR: 'true' },
      vi.fn().mockReturnValue('::ffff:c000:0280')
    )

    expect(address).toBe('::ffff:c000:280')
  })

  it('limits only the email sign-in endpoint and returns Retry-After', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, { method: 'POST' })
      expect(response.status, await response.text()).toBe(200)
    }

    const limited = await fetch(`${baseUrl}/api/auth/sign-in/email`, { method: 'POST' })
    const unrelated = await fetch(`${baseUrl}/api/auth/get-session`, { method: 'GET' })

    expect(limited.status).toBe(429)
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(unrelated.status).toBe(200)
  })

  it('stores a digest instead of the client address', async () => {
    await fetch(`${baseUrl}/api/auth/sign-in/email`, { method: 'POST' })

    const [bucket] = await database.db.select().from(rateLimitBuckets)
    expect(bucket?.bucketKey).toMatch(/^auth-sign-in:[a-f0-9]{64}$/)
    expect(bucket?.bucketKey).not.toContain('127.0.0.1')
  })
})
