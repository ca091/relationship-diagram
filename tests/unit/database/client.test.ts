// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { closeDatabase, resolveDatabaseOptions } from '../../../server/database/client'

describe('resolveDatabaseOptions', () => {
  it('uses a single connection in Vercel and other truthy serverless environments', () => {
    expect(resolveDatabaseOptions({ VERCEL: '1' })).toEqual({
      max: 1,
      idle_timeout: 20,
      connect_timeout: 10
    })
  })

  it('uses a conservative long-lived Node pool by default', () => {
    expect(resolveDatabaseOptions({})).toEqual({
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10
    })
  })

  it('accepts positive integer pool and idle-timeout overrides', () => {
    expect(resolveDatabaseOptions({
      VERCEL: '1',
      DATABASE_POOL_MAX: '3',
      DATABASE_IDLE_TIMEOUT_SECONDS: '45'
    })).toEqual({
      max: 3,
      idle_timeout: 45,
      connect_timeout: 10
    })
  })

  it('falls back for zero, negative, fractional, and non-numeric overrides', () => {
    expect(resolveDatabaseOptions({
      DATABASE_POOL_MAX: '0',
      DATABASE_IDLE_TIMEOUT_SECONDS: '-1'
    })).toEqual({
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10
    })
    expect(resolveDatabaseOptions({
      VERCEL: 'true',
      DATABASE_POOL_MAX: '2.5',
      DATABASE_IDLE_TIMEOUT_SECONDS: 'not-a-number'
    })).toEqual({
      max: 1,
      idle_timeout: 20,
      connect_timeout: 10
    })
  })
})

describe('closeDatabase', () => {
  it('is a no-op before the lazy application database is initialized', async () => {
    await expect(closeDatabase()).resolves.toBeUndefined()
  })
})
