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
    writeOutput: vi.fn(),
    ...overrides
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

  it('requires explicit confirmation for remote create and update', async () => {
    const deps = dependencies({ environment: remoteEnvironment })
    await expect(runGraphData(['create', '--file', 'snapshot.json'], deps))
      .rejects.toThrow('Remote writes require --confirm-write')
    await expect(runGraphData(['update', '--slug', fictionalSnapshot.work.slug, '--file', 'snapshot.json'], deps))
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
