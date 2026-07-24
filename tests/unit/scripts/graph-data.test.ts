// @vitest-environment node

import { describe, expect, it, vi } from 'vitest'

import { fictionalSnapshot } from '../../fixtures/fictional-work'
import { GraphDataClient } from '../../../scripts/graph-data/client'
import { runGraphData } from '../../../scripts/graph-data/commands'
import {
  isLocalApiUrl,
  resolveGraphDataEnvironment
} from '../../../scripts/graph-data/environment'

const WORK_ID = '11111111-1111-4111-8111-111111111111'
const SNAPSHOT_ID = '22222222-2222-4222-8222-222222222222'
const snapshotJson = JSON.stringify(fictionalSnapshot)

const localEnvironment = {
  baseUrl: new URL('http://127.0.0.1:3000'),
  apiKey: 'local-secret',
  local: true
}
const remoteEnvironment = {
  baseUrl: new URL('https://graphs.example.com'),
  apiKey: 'remote-secret',
  local: false
}

const workSummary = {
  id: WORK_ID,
  slug: fictionalSnapshot.work.slug,
  title: fictionalSnapshot.work.title,
  unitType: fictionalSnapshot.work.unitType,
  totalUnits: fictionalSnapshot.work.totalUnits,
  currentSnapshotId: SNAPSHOT_ID,
  currentVersion: 1,
  updatedAt: '2026-07-22T00:00:00.000Z'
}

function response(body: unknown, init: ResponseInit = {}): Response {
  return new Response(body === undefined ? undefined : JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', ...init.headers },
    ...init
  })
}

function dependencies(overrides: Record<string, unknown> = {}) {
  return {
    environment: localEnvironment,
    fetch: vi.fn(),
    readTextFile: vi.fn().mockResolvedValue(snapshotJson),
    writeTextFile: vi.fn().mockResolvedValue(undefined),
    makeDirectory: vi.fn().mockResolvedValue(undefined),
    dataRoot: '/repo/data',
    writeOutput: vi.fn(),
    ...overrides
  }
}

const snapshotResponse = {
  schemaVersion: 1,
  work: {
    id: WORK_ID,
    slug: fictionalSnapshot.work.slug,
    title: fictionalSnapshot.work.title,
    unitType: fictionalSnapshot.work.unitType,
    totalUnits: fictionalSnapshot.work.totalUnits,
    createdAt: '2026-07-22T00:00:00.000Z',
    updatedAt: '2026-07-22T00:00:00.000Z'
  },
  snapshot: {
    id: SNAPSHOT_ID,
    version: 1,
    contentHash: 'snapshot-hash',
    createdAt: '2026-07-22T00:00:00.000Z',
    payload: fictionalSnapshot
  }
}

describe('graph:data environment policy', () => {
  it('treats only loopback hostnames as local', () => {
    expect(isLocalApiUrl('http://localhost:3000')).toBe(true)
    expect(isLocalApiUrl('http://127.0.0.1:3000')).toBe(true)
    expect(isLocalApiUrl('http://[::1]:3000')).toBe(true)
    expect(isLocalApiUrl('https://graphs.example.com')).toBe(false)
    expect(isLocalApiUrl('https://localhost.example.com')).toBe(false)
  })

  it('gives process environment values precedence over .env values', () => {
    expect(resolveGraphDataEnvironment(
      { RELATIONSHIP_API_KEY: 'process-key' },
      {
        RELATIONSHIP_API_BASE_URL: 'http://localhost:3000',
        RELATIONSHIP_API_KEY: 'file-key'
      }
    )).toMatchObject({ apiKey: 'process-key', local: true })
  })
})

describe('graph:data command policy', () => {
  it('validates a snapshot and prints normalized counts without an API environment', async () => {
    const deps = dependencies({ environment: undefined })
    await runGraphData(['validate', '--file', 'snapshot.json'], deps)

    expect(deps.fetch).not.toHaveBeenCalled()
    expect(deps.writeOutput).toHaveBeenCalledWith(expect.stringMatching(/characters=3.*relationships=2.*sha256=/))
  })

  it('validates JSON before making a create request', async () => {
    const deps = dependencies({ readTextFile: vi.fn().mockResolvedValue('{"invalid":true}') })
    await expect(runGraphData(['create', '--file', 'snapshot.json'], deps)).rejects.toThrow()
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('requires explicit confirmation for remote create, update, and import', async () => {
    const deps = dependencies({ environment: remoteEnvironment })
    await expect(runGraphData(['create', '--file', 'snapshot.json'], deps))
      .rejects.toThrow('Remote writes require --confirm-write')
    await expect(runGraphData(['update', '--slug', fictionalSnapshot.work.slug, '--file', 'snapshot.json'], deps))
      .rejects.toThrow('Remote writes require --confirm-write')
    await expect(runGraphData(['import', '--slug', fictionalSnapshot.work.slug], deps))
      .rejects.toThrow('Remote writes require --confirm-write')
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('resolves an update by slug and forwards the current strong ETag', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ schemaVersion: 1, works: [workSummary] }))
      .mockResolvedValueOnce(response(
        { schemaVersion: 1, work: workSummary, snapshot: { id: SNAPSHOT_ID, payload: fictionalSnapshot } },
        { headers: { ETag: `"revision-${SNAPSHOT_ID}"` } }
      ))
      .mockResolvedValueOnce(response(
        { schemaVersion: 1, work: workSummary, snapshot: { id: SNAPSHOT_ID, payload: fictionalSnapshot } },
        { headers: { ETag: `"revision-${SNAPSHOT_ID}"` } }
      ))
    const deps = dependencies({ fetch: fetchMock })

    await runGraphData(['update', '--slug', fictionalSnapshot.work.slug, '--file', 'snapshot.json'], deps)

    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      `http://127.0.0.1:3000/api/content/works/${WORK_ID}`
    )
    const request = fetchMock.mock.calls[2]?.[1] as RequestInit
    expect(request.method).toBe('PUT')
    expect(new Headers(request.headers).get('if-match')).toBe(`"revision-${SNAPSHOT_ID}"`)
  })

  it('exports the current snapshot and directly renderable Cytoscape elements', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ schemaVersion: 1, works: [workSummary] }))
      .mockResolvedValueOnce(response(snapshotResponse, {
        headers: { ETag: `"revision-${SNAPSHOT_ID}"` }
      }))
    const deps = dependencies({ fetch: fetchMock })

    await runGraphData(['export', '--slug', fictionalSnapshot.work.slug], deps)

    expect(deps.makeDirectory).toHaveBeenCalledWith('/repo/data/the-signal')
    expect(deps.writeTextFile).toHaveBeenCalledTimes(2)
    const writes = new Map(deps.writeTextFile.mock.calls.map(([path, contents]) => [path, contents]))
    expect(JSON.parse(writes.get('/repo/data/the-signal/snapshot.json') as string)).toEqual(fictionalSnapshot)

    const elements = JSON.parse(writes.get('/repo/data/the-signal/cytoscape.json') as string) as Array<{
      group: string
      data: Record<string, unknown>
    }>
    expect(elements.some(element => element.data.kind === 'faction')).toBe(true)
    expect(elements.some(element => element.data.parent === 'faction:wardens')).toBe(true)
    expect(elements.some(element => element.group === 'edges')).toBe(true)
    expect(writes.get('/repo/data/the-signal/cytoscape.json')).not.toContain('source-archive')
  })

  it('imports a missing work by creating it and refreshes both portable files', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ schemaVersion: 1, works: [] }))
      .mockResolvedValueOnce(response(snapshotResponse, {
        headers: { ETag: `"revision-${SNAPSHOT_ID}"` }
      }))
    const deps = dependencies({ fetch: fetchMock })

    await runGraphData(['import', '--slug', fictionalSnapshot.work.slug], deps)

    expect(deps.readTextFile).toHaveBeenCalledWith('/repo/data/the-signal/snapshot.json')
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://127.0.0.1:3000/api/content/works')
    expect((fetchMock.mock.calls[1]?.[1] as RequestInit).method).toBe('POST')
    expect(deps.writeTextFile).toHaveBeenCalledTimes(2)
    expect(deps.writeOutput).toHaveBeenCalledWith(expect.stringContaining('imported action=created'))
  })

  it('imports an existing work with the current strong ETag', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ schemaVersion: 1, works: [workSummary] }))
      .mockResolvedValueOnce(response(snapshotResponse, {
        headers: { ETag: `"revision-${SNAPSHOT_ID}"` }
      }))
      .mockResolvedValueOnce(response(snapshotResponse, {
        headers: { ETag: `"revision-${SNAPSHOT_ID}"` }
      }))
    const deps = dependencies({ fetch: fetchMock })

    await runGraphData(['import', '--slug', fictionalSnapshot.work.slug], deps)

    const request = fetchMock.mock.calls[2]?.[1] as RequestInit
    expect(request.method).toBe('PUT')
    expect(new Headers(request.headers).get('if-match')).toBe(`"revision-${SNAPSHOT_ID}"`)
    expect(deps.writeOutput).toHaveBeenCalledWith(expect.stringContaining('imported action=updated'))
  })

  it('rejects unsafe data slugs and mismatched snapshot slugs before contacting the API', async () => {
    const unsafeDeps = dependencies()
    await expect(runGraphData(['export', '--slug', '../secret'], unsafeDeps)).rejects.toThrow('slug')
    expect(unsafeDeps.fetch).not.toHaveBeenCalled()
    expect(unsafeDeps.writeTextFile).not.toHaveBeenCalled()

    const mismatchedDeps = dependencies()
    await expect(runGraphData(['import', '--slug', 'different-work'], mismatchedDeps))
      .rejects.toThrow('does not match')
    expect(mismatchedDeps.fetch).not.toHaveBeenCalled()
    expect(mismatchedDeps.writeTextFile).not.toHaveBeenCalled()
  })

  it('rejects missing or invalid imported snapshots before contacting the API', async () => {
    const missingDeps = dependencies({
      readTextFile: vi.fn().mockRejectedValue(new Error('ENOENT: snapshot.json'))
    })
    await expect(runGraphData(['import', '--slug', fictionalSnapshot.work.slug], missingDeps))
      .rejects.toThrow('ENOENT')
    expect(missingDeps.fetch).not.toHaveBeenCalled()

    const invalidDeps = dependencies({
      readTextFile: vi.fn().mockResolvedValue('{"schemaVersion":1}')
    })
    await expect(runGraphData(['import', '--slug', fictionalSnapshot.work.slug], invalidDeps))
      .rejects.toThrow()
    expect(invalidDeps.fetch).not.toHaveBeenCalled()
  })

  it('requires an exact slug confirmation before delete contacts the API', async () => {
    const deps = dependencies()
    await expect(runGraphData(['delete', '--slug', 'three-body'], deps))
      .rejects.toThrow('--confirm three-body')
    await expect(runGraphData(['delete', '--slug', 'three-body', '--confirm', 'wrong'], deps))
      .rejects.toThrow('--confirm three-body')
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('rejects invalid command options and versions before contacting the API', async () => {
    const deps = dependencies()
    await expect(runGraphData(['list', '--slug', 'unexpected'], deps))
      .rejects.toThrow('Unknown option')
    await expect(runGraphData(['get', '--slug', 'the-signal', '--version', '0'], deps))
      .rejects.toThrow('--version must be a positive integer')
    expect(deps.fetch).not.toHaveBeenCalled()
  })
})

describe('GraphDataClient', () => {
  it('sends bearer auth but never includes the secret in HTTP errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(
      { statusMessage: `Request rejected: ${remoteEnvironment.apiKey}` },
      { status: 409 }
    ))
    const client = new GraphDataClient(remoteEnvironment, fetchMock)

    const error = await client.list().catch(reason => reason as Error)
    expect(error.message).toContain('Request rejected')
    expect(error.message).not.toContain(remoteEnvironment.apiKey)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://graphs.example.com/api/content/works',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer remote-secret' }) })
    )
  })
})
