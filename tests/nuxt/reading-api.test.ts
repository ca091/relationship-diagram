// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp, createRouter, toNodeListener } from 'h3'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createReadingArchive } from '../../server/features/reading/reading-archive'
import { readingManifest, readingTexts, readingWork } from '../fixtures/reading-work'

const works = vi.hoisted(() => ({ listPublishedWorks: vi.fn(), getPublishedGraphBySlug: vi.fn() }))
vi.mock('../../server/features/works/public-work.repository', () => works)

// eslint-disable-next-line import/first
import listHandler from '../../server/api/reading/index.get'
// eslint-disable-next-line import/first
import directoryHandler from '../../server/api/reading/[slug]/index.get'
// eslint-disable-next-line import/first
import chapterHandler from '../../server/api/reading/[slug]/chapters/[id].get'

let directory: string
let baseUrl: string
let server: Server
const previousDirectory = process.env.READING_DATA_DIR
beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'reading-http-'))
  process.env.READING_DATA_DIR = directory
  await writeFile(join(directory, 'the-signal.zip'), createReadingArchive(readingManifest, readingTexts))
  works.listPublishedWorks.mockResolvedValue([readingWork.work])
  works.getPublishedGraphBySlug.mockImplementation(async (slug: string) => slug === 'the-signal' ? readingWork : null)
  const router = createRouter()
  router.get('/api/reading', listHandler)
  router.get('/api/reading/:slug', directoryHandler)
  router.get('/api/reading/:slug/chapters/:id', chapterHandler)
  const app = createApp().use(router.handler)
  server = createServer(toNodeListener(app))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('HTTP test server unavailable')
  baseUrl = `http://127.0.0.1:${address.port}`
})
afterAll(async () => {
  if (previousDirectory === undefined) delete process.env.READING_DATA_DIR
  else process.env.READING_DATA_DIR = previousDirectory
  await new Promise<void>(resolve => server.close(() => resolve()))
  await rm(directory, { recursive: true, force: true })
})

describe('reading HTTP API', () => {
  it('serves matched directories and text with no-store, without revision caching', async () => {
    for (const path of ['/api/reading', '/api/reading/the-signal', '/api/reading/the-signal/chapters/chapter-3']) {
      const response = await fetch(`${baseUrl}${path}`, { headers: { 'If-None-Match': '*' } })
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(response.headers.get('etag')).toBeNull()
      const text = await response.text()
      expect(text).not.toMatch(/source-archive|A Warden scout|The Voice|reading-http-/)
    }
  })

  it('reports missing chapters without exposing arbitrary files and rereads replacements', async () => {
    expect((await fetch(`${baseUrl}/api/reading/the-signal/chapters/unknown`)).status).toBe(404)
    expect((await fetch(`${baseUrl}/api/reading/missing`)).status).toBe(404)
    const missing = await fetch(`${baseUrl}/api/reading/the-signal/chapters/chapter-4`)
    expect((await missing.json()).chapter.text).toBeNull()
    await writeFile(join(directory, 'the-signal.zip'), createReadingArchive(readingManifest, { ...readingTexts, 'chapters/chapter-1.txt': '修订后的正文' }))
    const response = await fetch(`${baseUrl}/api/reading/the-signal/chapters/chapter-1`)
    expect((await response.json()).chapter.text).toBe('修订后的正文')
  })
})
