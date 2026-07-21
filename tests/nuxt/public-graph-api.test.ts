// @vitest-environment node

import { createServer, type Server } from 'node:http'

import { createApp, createRouter, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { fictionalWork } from '../fixtures/fictional-work'

const repositoryMocks = vi.hoisted(() => ({
  getPublishedGraphBySlug: vi.fn(),
  listPublishedWorks: vi.fn()
}))

vi.mock('../../server/features/works/public-work.repository', () => repositoryMocks)

// eslint-disable-next-line import/first
import worksHandler from '../../server/api/works/index.get'
// eslint-disable-next-line import/first
import graphHandler from '../../server/api/works/[slug]/graph.get'
// eslint-disable-next-line import/first
import characterHandler from '../../server/api/works/[slug]/characters/[key].get'
// eslint-disable-next-line import/first
import relationshipHandler from '../../server/api/works/[slug]/relationships/[key].get'

let server: Server
let baseUrl: string

beforeAll(async () => {
  const app = createApp()
  const router = createRouter()

  router.get('/api/works', worksHandler)
  router.get('/api/works/:slug/graph', graphHandler)
  router.get('/api/works/:slug/characters/:key', characterHandler)
  router.get('/api/works/:slug/relationships/:key', relationshipHandler)
  app.use(router.handler)

  server = createServer(toNodeListener(app))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))

  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to TCP')
  baseUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  })
})

beforeEach(() => {
  repositoryMocks.getPublishedGraphBySlug.mockReset()
  repositoryMocks.listPublishedWorks.mockReset()
  repositoryMocks.getPublishedGraphBySlug.mockResolvedValue(fictionalWork)
  repositoryMocks.listPublishedWorks.mockResolvedValue([
    {
      id: fictionalWork.work.id,
      slug: fictionalWork.work.slug,
      title: fictionalWork.work.title,
      unitType: fictionalWork.work.unitType,
      totalUnits: fictionalWork.work.totalUnits,
      revision: fictionalWork.revision
    }
  ])
})

describe('public work API', () => {
  it('returns a stable, public-only catalogue', async () => {
    const response = await fetch(`${baseUrl}/api/works`)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('public, max-age=60, stale-while-revalidate=300')
    expect(body).toEqual({
      schemaVersion: 1,
      works: [{
        id: 'work-the-signal',
        slug: 'the-signal',
        title: 'The Signal',
        unitType: 'episode',
        totalUnits: 4,
        revision: { id: 'revision-1', version: 1 }
      }]
    })
    expect(JSON.stringify(body)).not.toMatch(/draft|prompt|aiLog|currentPublishedRevisionId/i)
  })

  it('returns the published graph with schema version and revision cache headers', async () => {
    const response = await fetch(`${baseUrl}/api/works/the-signal/graph`)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(response.headers.get('etag')).toBe('"revision-revision-1"')
    expect(response.headers.get('cache-control')).toBe('public, max-age=60, stale-while-revalidate=300')
    expect(body.schemaVersion).toBe(2)
    expect(body.revision).toEqual({ id: 'revision-1', version: 1 })
    expect(JSON.stringify(body)).not.toMatch(/prompt|aiLog|currentPublishedRevisionId/i)
  })

  it('returns 304 without a body when If-None-Match matches the revision', async () => {
    const response = await fetch(`${baseUrl}/api/works/the-signal/graph`, {
      headers: { 'If-None-Match': '"revision-revision-1"' }
    })

    expect(response.status).toBe(304)
    expect(response.headers.get('etag')).toBe('"revision-revision-1"')
    expect(response.headers.get('cache-control')).toBe('public, max-age=60, stale-while-revalidate=300')
    expect(await response.text()).toBe('')
  })

  it('does not reveal missing or unpublished works', async () => {
    repositoryMocks.getPublishedGraphBySlug.mockResolvedValueOnce(null)

    const response = await fetch(`${baseUrl}/api/works/unpublished/graph`)
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body.statusMessage).toBe('Work not found')
    expect(JSON.stringify(body)).not.toMatch(/draft|unpublished|revision/i)
  })

  it('returns an explicit public character detail DTO', async () => {
    const response = await fetch(`${baseUrl}/api/works/the-signal/characters/aria`, {
      headers: { 'If-Match': '"revision-revision-1"' }
    })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({
      schemaVersion: 1,
      work: { slug: 'the-signal', title: 'The Signal' },
      revision: { id: 'revision-1', version: 1 },
      character: fictionalWork.characters[0],
      faction: fictionalWork.factions[0]
    })
    expect(response.headers.get('etag')).toBe('"revision-revision-1"')
    expect(JSON.stringify(body)).not.toMatch(/prompt|aiLog|sortOrder|currentPublishedRevisionId/i)
  })

  it('returns an explicit public relationship detail DTO', async () => {
    const relationshipKey = encodeURIComponent('aria:friend:borin')
    const response = await fetch(`${baseUrl}/api/works/the-signal/relationships/${relationshipKey}`, {
      headers: { 'If-Match': '"revision-revision-1"' }
    })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({
      schemaVersion: 1,
      work: { slug: 'the-signal', title: 'The Signal' },
      revision: { id: 'revision-1', version: 1 },
      relationship: fictionalWork.relationships[0],
      source: { key: 'aria', name: 'Aria Venn' },
      target: { key: 'borin', name: 'Borin Hale' }
    })
    expect(response.headers.get('etag')).toBe('"revision-revision-1"')
    expect(JSON.stringify(body)).not.toMatch(/prompt|aiLog|sortOrder|currentPublishedRevisionId/i)
  })

  it('rejects stale or weak detail preconditions before entity lookup', async () => {
    const stale = await fetch(`${baseUrl}/api/works/the-signal/characters/missing`, {
      headers: { 'If-Match': '"revision-revision-old"' }
    })
    const weak = await fetch(`${baseUrl}/api/works/the-signal/relationships/missing`, {
      headers: { 'If-Match': 'W/"revision-revision-1"' }
    })

    expect(stale.status).toBe(412)
    expect(weak.status).toBe(412)
    await expect(stale.json()).resolves.toMatchObject({ statusMessage: 'Published revision changed' })
    await expect(weak.json()).resolves.toMatchObject({ statusMessage: 'Published revision changed' })
  })

  it('returns 404 for missing entities and malformed route params', async () => {
    const missingCharacter = await fetch(`${baseUrl}/api/works/the-signal/characters/missing`)
    const missingRelationship = await fetch(`${baseUrl}/api/works/the-signal/relationships/missing`)
    const malformedKey = await fetch(`${baseUrl}/api/works/the-signal/characters/%E0%A4%A`)

    expect(missingCharacter.status).toBe(404)
    expect(missingRelationship.status).toBe(404)
    expect(malformedKey.status).toBe(404)
    await expect(missingCharacter.json()).resolves.toMatchObject({ statusMessage: 'Character not found' })
    await expect(missingRelationship.json()).resolves.toMatchObject({ statusMessage: 'Relationship not found' })
  })
})
