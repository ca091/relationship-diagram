// @vitest-environment node

import { createServer, type Server } from 'node:http'

import { createApp, createRouter, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ContentDeleteConfirmationError,
  ContentNotFoundError,
  ContentPreconditionError,
  ContentSlugConflictError
} from '../../server/features/content/content.errors'
import { fictionalSnapshot } from '../fixtures/fictional-work'

const repositoryMocks = vi.hoisted(() => ({
  listWorks: vi.fn(),
  getCurrent: vi.fn(),
  listVersions: vi.fn(),
  getVersion: vi.fn(),
  create: vi.fn(),
  replace: vi.fn(),
  delete: vi.fn()
}))

vi.mock('../../server/features/content/content.repository', () => ({
  getContentRepository: () => repositoryMocks
}))

// eslint-disable-next-line import/first
import listWorksHandler from '../../server/api/content/works/index.get'
// eslint-disable-next-line import/first
import createWorkHandler from '../../server/api/content/works/index.post'
// eslint-disable-next-line import/first
import getWorkHandler from '../../server/api/content/works/[id].get'
// eslint-disable-next-line import/first
import replaceWorkHandler from '../../server/api/content/works/[id].put'
// eslint-disable-next-line import/first
import deleteWorkHandler from '../../server/api/content/works/[id].delete'
// eslint-disable-next-line import/first
import listVersionsHandler from '../../server/api/content/works/[id]/versions/index.get'
// eslint-disable-next-line import/first
import getVersionHandler from '../../server/api/content/works/[id]/versions/[version].get'

const VALID_KEY = 'content-api-test-key'
const WORK_ID = '11111111-1111-4111-8111-111111111111'
const SNAPSHOT_ID = '22222222-2222-4222-8222-222222222222'
const STALE_SNAPSHOT_ID = '33333333-3333-4333-8333-333333333333'
const etag = `"revision-${SNAPSHOT_ID}"`

const record = {
  work: {
    id: WORK_ID,
    slug: fictionalSnapshot.work.slug,
    title: fictionalSnapshot.work.title,
    unitType: fictionalSnapshot.work.unitType,
    totalUnits: fictionalSnapshot.work.totalUnits,
    createdAt: new Date('2026-07-22T00:00:00.000Z'),
    updatedAt: new Date('2026-07-22T00:00:00.000Z')
  },
  snapshot: {
    id: SNAPSHOT_ID,
    version: 1,
    contentHash: 'content-hash',
    payload: fictionalSnapshot,
    createdAt: new Date('2026-07-22T00:00:00.000Z')
  }
}

const bearer = (key = VALID_KEY) => ({ Authorization: `Bearer ${key}` })

let server: Server
let baseUrl: string

beforeAll(async () => {
  const app = createApp()
  const router = createRouter()

  router.get('/api/content/works', listWorksHandler)
  router.post('/api/content/works', createWorkHandler)
  router.get('/api/content/works/:id', getWorkHandler)
  router.put('/api/content/works/:id', replaceWorkHandler)
  router.delete('/api/content/works/:id', deleteWorkHandler)
  router.get('/api/content/works/:id/versions', listVersionsHandler)
  router.get('/api/content/works/:id/versions/:version', getVersionHandler)
  app.use(router.handler)

  server = createServer(toNodeListener(app))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to TCP')
  baseUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  delete process.env.RELATIONSHIP_API_KEY
  await new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  })
})

beforeEach(() => {
  process.env.RELATIONSHIP_API_KEY = VALID_KEY
  for (const mock of Object.values(repositoryMocks)) mock.mockReset()
  repositoryMocks.listWorks.mockResolvedValue([{ ...record.work, currentSnapshotId: SNAPSHOT_ID, currentVersion: 1 }])
  repositoryMocks.getCurrent.mockResolvedValue(record)
  repositoryMocks.listVersions.mockResolvedValue([record.snapshot])
  repositoryMocks.getVersion.mockResolvedValue(record)
  repositoryMocks.create.mockResolvedValue(record)
  repositoryMocks.replace.mockResolvedValue(record)
  repositoryMocks.delete.mockResolvedValue(undefined)
})

describe('protected content API', () => {
  it('requires the configured bearer key on every route', async () => {
    const requests: Array<[string, string, Record<string, string> | undefined, string | undefined]> = [
      ['GET', '/api/content/works', undefined, undefined],
      ['POST', '/api/content/works', { 'Content-Type': 'application/json' }, JSON.stringify(fictionalSnapshot)],
      ['GET', `/api/content/works/${WORK_ID}`, undefined, undefined],
      ['PUT', `/api/content/works/${WORK_ID}`, { 'Content-Type': 'application/json', 'If-Match': etag }, JSON.stringify(fictionalSnapshot)],
      ['DELETE', `/api/content/works/${WORK_ID}`, { 'If-Match': etag, 'X-Confirm-Work-Slug': fictionalSnapshot.work.slug }, undefined],
      ['GET', `/api/content/works/${WORK_ID}/versions`, undefined, undefined],
      ['GET', `/api/content/works/${WORK_ID}/versions/1`, undefined, undefined]
    ]

    for (const [method, path, headers, body] of requests) {
      const missing = await fetch(`${baseUrl}${path}`, { method, headers, body })
      const wrong = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { ...headers, ...bearer('wrong') },
        body
      })
      expect(missing.status, `${method} ${path} without key`).toBe(401)
      expect(wrong.status, `${method} ${path} with wrong key`).toBe(401)
      expect(missing.headers.get('cache-control')).toBe('no-store')
    }
  })

  it('returns 503 when the server key is not configured', async () => {
    delete process.env.RELATIONSHIP_API_KEY
    const response = await fetch(`${baseUrl}/api/content/works`, { headers: bearer() })

    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('serves all read routes without exposing CORS', async () => {
    const catalogue = await fetch(`${baseUrl}/api/content/works`, {
      headers: { ...bearer(), Origin: 'https://untrusted.example' }
    })
    const current = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, { headers: bearer() })
    const versions = await fetch(`${baseUrl}/api/content/works/${WORK_ID}/versions`, { headers: bearer() })
    const version = await fetch(`${baseUrl}/api/content/works/${WORK_ID}/versions/1`, { headers: bearer() })

    expect(catalogue.status).toBe(200)
    expect(current.status).toBe(200)
    expect(versions.status).toBe(200)
    expect(version.status).toBe(200)
    expect(catalogue.headers.get('access-control-allow-origin')).toBeNull()
    expect(current.headers.get('etag')).toBe(etag)
    await expect(current.json()).resolves.toMatchObject({
      schemaVersion: 1,
      work: { id: WORK_ID, slug: fictionalSnapshot.work.slug },
      snapshot: { id: SNAPSHOT_ID, version: 1, payload: fictionalSnapshot }
    })
    await expect(versions.json()).resolves.toMatchObject({ schemaVersion: 1, versions: [{ id: SNAPSHOT_ID, version: 1 }] })
  })

  it('creates a validated V1 snapshot and returns its strong ETag', async () => {
    const response = await fetch(`${baseUrl}/api/content/works`, {
      method: 'POST',
      headers: { ...bearer(), 'Content-Type': 'application/json' },
      body: JSON.stringify(fictionalSnapshot)
    })

    expect(response.status).toBe(201)
    expect(response.headers.get('etag')).toBe(etag)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(repositoryMocks.create).toHaveBeenCalledWith(fictionalSnapshot)
  })

  it('accepts only one exact strong snapshot ETag for replacement', async () => {
    const invalidValidators = [undefined, '*', `W/${etag}`, `${etag}, "revision-${STALE_SNAPSHOT_ID}"`, 'not-an-etag']
    for (const validator of invalidValidators) {
      const headers: Record<string, string> = { ...bearer(), 'Content-Type': 'application/json' }
      if (validator) headers['If-Match'] = validator
      const response = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, {
        method: 'PUT', headers, body: JSON.stringify(fictionalSnapshot)
      })
      expect(response.status, `If-Match ${validator}`).toBe(412)
    }

    const response = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, {
      method: 'PUT',
      headers: { ...bearer(), 'Content-Type': 'application/json', 'If-Match': etag },
      body: JSON.stringify(fictionalSnapshot)
    })
    expect(response.status).toBe(200)
    expect(repositoryMocks.replace).toHaveBeenCalledWith(WORK_ID, SNAPSHOT_ID, fictionalSnapshot)
  })

  it('maps stale writes and slug conflicts to explicit HTTP errors', async () => {
    repositoryMocks.replace.mockRejectedValueOnce(new ContentPreconditionError())
    const stale = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, {
      method: 'PUT',
      headers: {
        ...bearer(),
        'Content-Type': 'application/json',
        'If-Match': `"revision-${STALE_SNAPSHOT_ID}"`
      },
      body: JSON.stringify(fictionalSnapshot)
    })
    repositoryMocks.create.mockRejectedValueOnce(new ContentSlugConflictError())
    const conflict = await fetch(`${baseUrl}/api/content/works`, {
      method: 'POST',
      headers: { ...bearer(), 'Content-Type': 'application/json' },
      body: JSON.stringify(fictionalSnapshot)
    })

    expect(stale.status).toBe(412)
    expect(conflict.status).toBe(409)
  })

  it('requires exact slug confirmation before permanent deletion', async () => {
    const missing = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, {
      method: 'DELETE', headers: { ...bearer(), 'If-Match': etag }
    })
    repositoryMocks.delete.mockRejectedValueOnce(new ContentDeleteConfirmationError())
    const wrong = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, {
      method: 'DELETE',
      headers: { ...bearer(), 'If-Match': etag, 'X-Confirm-Work-Slug': 'wrong-slug' }
    })
    const accepted = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, {
      method: 'DELETE',
      headers: { ...bearer(), 'If-Match': etag, 'X-Confirm-Work-Slug': fictionalSnapshot.work.slug }
    })

    expect(missing.status).toBe(409)
    expect(wrong.status).toBe(409)
    expect(accepted.status).toBe(204)
    expect(repositoryMocks.delete).toHaveBeenLastCalledWith(WORK_ID, SNAPSHOT_ID, fictionalSnapshot.work.slug)
  })

  it('rejects oversized and schema-invalid request bodies', async () => {
    const oversized = await fetch(`${baseUrl}/api/content/works`, {
      method: 'POST',
      headers: { ...bearer(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ padding: 'x'.repeat(1024 * 1024) })
    })
    const invalidSnapshot = {
      ...fictionalSnapshot,
      characters: [{ ...fictionalSnapshot.characters[0], name: '<script>' }]
    }
    const invalid = await fetch(`${baseUrl}/api/content/works`, {
      method: 'POST',
      headers: { ...bearer(), 'Content-Type': 'application/json' },
      body: JSON.stringify(invalidSnapshot)
    })

    expect(oversized.status).toBe(413)
    expect(invalid.status).toBe(422)
    const invalidBody = await invalid.json()
    expect(invalidBody.data.issues).toContainEqual(
      expect.objectContaining({ path: ['characters', 0, 'name'] })
    )
  })

  it('maps missing repository records to 404', async () => {
    repositoryMocks.getCurrent.mockRejectedValueOnce(new ContentNotFoundError())
    const response = await fetch(`${baseUrl}/api/content/works/${WORK_ID}`, { headers: bearer() })
    expect(response.status).toBe(404)
  })
})
