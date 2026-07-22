// @vitest-environment node

import { createServer, type Server } from 'node:http'

import { createApp, createError, createRouter, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const serviceMocks = vi.hoisted(() => ({
  commitImport: vi.fn(),
  createNextManagedRevisionWithApplicationDatabase: vi.fn(),
  createManagedWorkWithApplicationDatabase: vi.fn(),
  getManagedRevisionWithApplicationDatabase: vi.fn(),
  listManagedWorksWithApplicationDatabase: vi.fn(),
  listManagedRevisionsWithApplicationDatabase: vi.fn(),
  getManagedRevisionDiffWithApplicationDatabase: vi.fn(),
  previewImportWithApplicationDatabase: vi.fn(),
  publishManagedRevisionWithApplicationDatabase: vi.fn(),
  returnManagedRevisionToDraftWithApplicationDatabase: vi.fn(),
  submitManagedRevisionForReviewWithApplicationDatabase: vi.fn(),
  validateManagedRevisionWithApplicationDatabase: vi.fn()
}))

const boundaryMocks = vi.hoisted(() => ({
  enforceAdminRateLimit: vi.fn(),
  requireAdmin: vi.fn()
}))

vi.mock('../../server/features/revisions/revision.service', async () => ({
  ...await vi.importActual('../../server/features/revisions/revision.service'),
  createManagedWorkWithApplicationDatabase: serviceMocks.createManagedWorkWithApplicationDatabase,
  createNextManagedRevisionWithApplicationDatabase: serviceMocks.createNextManagedRevisionWithApplicationDatabase,
  getManagedRevisionWithApplicationDatabase: serviceMocks.getManagedRevisionWithApplicationDatabase,
  getManagedRevisionDiffWithApplicationDatabase: serviceMocks.getManagedRevisionDiffWithApplicationDatabase,
  listManagedWorksWithApplicationDatabase: serviceMocks.listManagedWorksWithApplicationDatabase,
  listManagedRevisionsWithApplicationDatabase: serviceMocks.listManagedRevisionsWithApplicationDatabase,
  publishManagedRevisionWithApplicationDatabase: serviceMocks.publishManagedRevisionWithApplicationDatabase,
  returnManagedRevisionToDraftWithApplicationDatabase: serviceMocks.returnManagedRevisionToDraftWithApplicationDatabase,
  submitManagedRevisionForReviewWithApplicationDatabase: serviceMocks.submitManagedRevisionForReviewWithApplicationDatabase,
  validateManagedRevisionWithApplicationDatabase: serviceMocks.validateManagedRevisionWithApplicationDatabase
}))

vi.mock('../../server/features/import/import.service', async () => ({
  ...await vi.importActual('../../server/features/import/import.service'),
  commitImportWithApplicationDatabase: serviceMocks.commitImport,
  previewImportWithApplicationDatabase: serviceMocks.previewImportWithApplicationDatabase
}))

vi.mock('../../server/utils/require-admin', () => ({ requireAdmin: boundaryMocks.requireAdmin }))
vi.mock('../../server/utils/admin-rate-limit', () => ({
  enforceAdminRateLimit: boundaryMocks.enforceAdminRateLimit
}))

// eslint-disable-next-line import/first
import {
  ContentVersionConflictError,
  RevisionNotPublishableError
} from '../../server/features/revisions/revision.service'
// eslint-disable-next-line import/first
import listWorksHandler from '../../server/api/admin/works/index.get'
// eslint-disable-next-line import/first
import createWorkHandler from '../../server/api/admin/works/index.post'
// eslint-disable-next-line import/first
import getRevisionHandler from '../../server/api/admin/works/[id]/revisions/[revisionId].get'
// eslint-disable-next-line import/first
import updateRevisionHandler from '../../server/api/admin/works/[id]/revisions/[revisionId].patch'
// eslint-disable-next-line import/first
import previewImportHandler from '../../server/api/admin/works/[id]/revisions/[revisionId]/import/preview.post'
// eslint-disable-next-line import/first
import commitImportHandler from '../../server/api/admin/works/[id]/revisions/[revisionId]/import/commit.post'
// eslint-disable-next-line import/first
import validateRevisionHandler from '../../server/api/admin/works/[id]/revisions/[revisionId]/validate.post'
// eslint-disable-next-line import/first
import publishRevisionHandler from '../../server/api/admin/works/[id]/revisions/[revisionId]/publish.post'
// eslint-disable-next-line import/first
import listRevisionsHandler from '../../server/api/admin/works/[id]/revisions/index.get'
// eslint-disable-next-line import/first
import createRevisionHandler from '../../server/api/admin/works/[id]/revisions/index.post'
// eslint-disable-next-line import/first
import getRevisionDiffHandler from '../../server/api/admin/works/[id]/revisions/[revisionId]/diff.get'

const workId = '20000000-0000-4000-8000-000000000001'
const revisionId = '20000000-0000-4000-8000-000000000011'
const revisionPath = `/api/admin/works/${workId}/revisions/${revisionId}`

let server: Server
let baseUrl: string

beforeAll(async () => {
  const app = createApp()
  const router = createRouter()
  router.get('/api/admin/works', listWorksHandler)
  router.post('/api/admin/works', createWorkHandler)
  router.get('/api/admin/works/:id/revisions/:revisionId', getRevisionHandler)
  router.get('/api/admin/works/:id/revisions', listRevisionsHandler)
  router.post('/api/admin/works/:id/revisions', createRevisionHandler)
  router.get('/api/admin/works/:id/revisions/:revisionId/diff', getRevisionDiffHandler)
  router.patch('/api/admin/works/:id/revisions/:revisionId', updateRevisionHandler)
  router.post('/api/admin/works/:id/revisions/:revisionId/import/preview', previewImportHandler)
  router.post('/api/admin/works/:id/revisions/:revisionId/import/commit', commitImportHandler)
  router.post('/api/admin/works/:id/revisions/:revisionId/validate', validateRevisionHandler)
  router.post('/api/admin/works/:id/revisions/:revisionId/publish', publishRevisionHandler)
  app.use(router.handler)

  server = createServer(toNodeListener(app))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind')
  baseUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  })
})

beforeEach(() => {
  vi.clearAllMocks()
  boundaryMocks.requireAdmin.mockResolvedValue({ user: { id: 'admin-1', role: 'admin' } })
  boundaryMocks.enforceAdminRateLimit.mockResolvedValue(undefined)
  serviceMocks.listManagedWorksWithApplicationDatabase.mockResolvedValue([])
  serviceMocks.createManagedWorkWithApplicationDatabase.mockResolvedValue({
    workId,
    revisionId,
    version: 1,
    contentVersion: 1
  })
  serviceMocks.getManagedRevisionWithApplicationDatabase.mockResolvedValue({
    workId,
    revision: { id: revisionId, version: 1, status: 'draft', contentVersion: 1 }
  })
  serviceMocks.listManagedRevisionsWithApplicationDatabase.mockResolvedValue([])
  serviceMocks.createNextManagedRevisionWithApplicationDatabase.mockResolvedValue({
    workId,
    revisionId: '20000000-0000-4000-8000-000000000012',
    version: 2,
    contentVersion: 1,
    baseRevisionId: revisionId
  })
  serviceMocks.getManagedRevisionDiffWithApplicationDatabase.mockResolvedValue({
    baseRevisionId: revisionId,
    revisionId: '20000000-0000-4000-8000-000000000012',
    diff: { work: { changed: false } }
  })
  serviceMocks.previewImportWithApplicationDatabase.mockResolvedValue({
    revisionId,
    contentVersion: 1,
    previewHash: 'a'.repeat(64),
    diff: {},
    issues: []
  })
  serviceMocks.commitImport.mockResolvedValue({ contentVersion: 2 })
  serviceMocks.validateManagedRevisionWithApplicationDatabase.mockResolvedValue({
    revisionId,
    contentVersion: 2,
    issues: []
  })
  serviceMocks.submitManagedRevisionForReviewWithApplicationDatabase.mockResolvedValue({
    revisionId,
    contentVersion: 2,
    issues: []
  })
  serviceMocks.publishManagedRevisionWithApplicationDatabase.mockResolvedValue({
    revisionId,
    version: 1,
    status: 'published'
  })
})

async function request(path: string, method = 'GET', body?: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
}

describe('administrator revision API', () => {
  it('requires an administrator before reading managed content', async () => {
    boundaryMocks.requireAdmin.mockRejectedValueOnce(createError({ statusCode: 401 }))

    const response = await request('/api/admin/works')

    expect(response.status).toBe(401)
    expect(serviceMocks.listManagedWorksWithApplicationDatabase).not.toHaveBeenCalled()
  })

  it('creates an empty V1 draft from a parsed work body', async () => {
    const body = {
      slug: 'the-signal',
      title: 'The Signal',
      unitType: 'episode',
      totalUnits: 4
    }
    const response = await request('/api/admin/works', 'POST', body)

    expect(response.status).toBe(201)
    expect(serviceMocks.createManagedWorkWithApplicationDatabase).toHaveBeenCalledWith(body)
    await expect(response.json()).resolves.toMatchObject({ workId, revisionId, version: 1 })
  })

  it('returns 400 before service calls for malformed input', async () => {
    const response = await request('/api/admin/works', 'POST', {
      slug: 'Not Valid',
      title: '',
      unitType: 'episode',
      totalUnits: 0
    })

    expect(response.status).toBe(400)
    expect(serviceMocks.createManagedWorkWithApplicationDatabase).not.toHaveBeenCalled()
    await expect(response.json()).resolves.toMatchObject({
      data: { code: 'invalid_request' }
    })
  })

  it('passes preview and commit concurrency tokens unchanged', async () => {
    const rawJson = '{"schemaVersion":1}'
    const preview = await request(`${revisionPath}/import/preview`, 'POST', { rawJson })
    const commit = await request(`${revisionPath}/import/commit`, 'POST', {
      rawJson,
      contentVersion: 1,
      previewHash: 'a'.repeat(64)
    })

    expect(preview.status).toBe(200)
    expect(commit.status).toBe(200)
    expect(serviceMocks.previewImportWithApplicationDatabase).toHaveBeenCalledWith({
      workId,
      revisionId,
      rawJson
    })
    expect(serviceMocks.commitImport).toHaveBeenCalledWith({
      workId,
      revisionId,
      rawJson,
      contentVersion: 1,
      previewHash: 'a'.repeat(64)
    })
  })

  it('lists version history, clones the current release and returns server-owned diff', async () => {
    const nextRevisionId = '20000000-0000-4000-8000-000000000012'
    const history = await request(`/api/admin/works/${workId}/revisions`)
    const clone = await request(`/api/admin/works/${workId}/revisions`, 'POST')
    const diff = await request(
      `/api/admin/works/${workId}/revisions/${nextRevisionId}/diff`
    )

    expect(history.status).toBe(200)
    expect(clone.status).toBe(201)
    expect(diff.status).toBe(200)
    expect(serviceMocks.listManagedRevisionsWithApplicationDatabase).toHaveBeenCalledWith({ workId })
    expect(serviceMocks.createNextManagedRevisionWithApplicationDatabase).toHaveBeenCalledWith({ workId })
    expect(serviceMocks.getManagedRevisionDiffWithApplicationDatabase).toHaveBeenCalledWith({
      workId,
      revisionId: nextRevisionId
    })
  })

  it('maps stale content to a sanitized 409 response', async () => {
    serviceMocks.commitImport.mockRejectedValueOnce(new ContentVersionConflictError())

    const response = await request(`${revisionPath}/import/commit`, 'POST', {
      rawJson: '{}',
      contentVersion: 1,
      previewHash: 'a'.repeat(64)
    })

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toMatchObject({
      data: { code: 'content_version_conflict' }
    })
  })

  it('returns complete blocking issues with 422', async () => {
    serviceMocks.submitManagedRevisionForReviewWithApplicationDatabase.mockRejectedValueOnce(
      new RevisionNotPublishableError({
        revisionId,
        contentVersion: 2,
        issues: [{
          id: 'layout.missing_character:layout:free:borin',
          code: 'layout.missing_character',
          severity: 'blocking',
          entityKind: 'layout',
          entityKey: 'free:borin',
          message: '布局缺少人物坐标'
        }]
      })
    )

    const response = await request(revisionPath, 'PATCH', {
      contentVersion: 2,
      status: 'review'
    })

    expect(response.status).toBe(422)
    await expect(response.json()).resolves.toMatchObject({
      data: {
        code: 'revision_not_publishable',
        issues: [{ code: 'layout.missing_character' }]
      }
    })
  })

  it('applies separate limits to import, validation and publish', async () => {
    boundaryMocks.enforceAdminRateLimit.mockRejectedValueOnce(createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests'
    }))

    const response = await request(`${revisionPath}/validate`, 'POST', { contentVersion: 2 })

    expect(response.status).toBe(429)
    expect(serviceMocks.validateManagedRevisionWithApplicationDatabase).not.toHaveBeenCalled()
  })

  it('does not expose unexpected error details', async () => {
    serviceMocks.publishManagedRevisionWithApplicationDatabase
      .mockRejectedValueOnce(new Error('password=secret database detail'))

    const response = await request(`${revisionPath}/publish`, 'POST', {
      contentVersion: 2,
      acknowledgedWarningIds: []
    })
    const body = await response.text()

    expect(response.status).toBe(500)
    expect(body).not.toContain('password=secret')
    expect(body).toContain('Internal Server Error')
  })
})
