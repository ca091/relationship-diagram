import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { expect, test } from '@playwright/test'

const execute = promisify(execFile)
const slug = 'the-signal'
const apiBaseUrl = 'http://127.0.0.1:4173'
const apiKey = 'e2e-only-content-key-at-least-32-characters'

async function graphData(...args: string[]) {
  return execute('pnpm', ['graph:data', ...args], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      RELATIONSHIP_API_BASE_URL: apiBaseUrl,
      RELATIONSHIP_API_KEY: apiKey
    }
  })
}

async function showFullGraph(page: import('@playwright/test').Page) {
  await expect(page.locator('[data-relationship-graph]')).toHaveAttribute(
    'data-node-count',
    '1',
    { timeout: 30_000 }
  )
  await page.getByRole('button', { name: '查看完整关系' }).click()
  await expect(page.getByRole('dialog')).toContainText('确认显示完整关系？')
  await page.getByRole('button', { name: '确认显示全部' }).click()
  await expect(page.getByText('完整关系', { exact: true })).toBeVisible()
}

test('CLI create, update and delete closes the real Cytoscape loop', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'Mutates the shared E2E database once')
  test.setTimeout(90_000)

  const created = await graphData('create', '--file', 'tests/fixtures/e2e-content-v1.json')
  expect(created.stdout).toContain('created slug=the-signal version=1')

  await page.goto(`/works/${slug}`)
  await expect(page.getByRole('heading', { level: 1, name: 'The Signal' })).toBeVisible()
  const graph = page.locator('[data-relationship-graph]')
  await showFullGraph(page)
  await expect(graph).toHaveAttribute('data-node-count', '3')
  await expect(graph).toHaveAttribute('data-edge-count', '2')
  expect(await graph.locator('canvas').count()).toBeGreaterThan(0)

  await page.getByRole('button', { name: '语义列表' }).click()
  const ariaButton = page.getByRole('button', { name: '查看人物 Aria Venn 的详情' })
  await ariaButton.click()
  await expect(page.locator('[data-graph-details]')).toContainText('The Scout')
  await page.getByRole('button', { name: '关闭详情' }).click()

  const before = await page.request.get(`/api/works/${slug}/graph`, {
    headers: { 'Cache-Control': 'no-cache' }
  })
  const beforeEtag = before.headers().etag
  expect(beforeEtag).toBeTruthy()

  const updated = await graphData(
    'update', '--slug', slug, '--file', 'tests/fixtures/e2e-content-v2.json'
  )
  expect(updated.stdout).toContain('updated slug=the-signal version=2')

  const after = await page.request.get(`/api/works/${slug}/graph`, {
    headers: { 'Cache-Control': 'no-cache' }
  })
  expect(after.headers().etag).toBeTruthy()
  expect(after.headers().etag).not.toBe(beforeEtag)

  await page.setExtraHTTPHeaders({ 'Cache-Control': 'no-cache' })
  await page.goto(`/works/${slug}?snapshot=2`)
  await showFullGraph(page)
  await expect(page.locator('[data-relationship-graph]')).toHaveAttribute('data-node-count', '4')
  await expect(page.locator('[data-relationship-graph]')).toHaveAttribute('data-edge-count', '3')

  const deleted = await graphData('delete', '--slug', slug, '--confirm', slug)
  expect(deleted.stdout).toContain('deleted slug=the-signal')
  await page.goto(`/works/${slug}?deleted=1`)
  await expect(page.getByText('没有找到这部公开作品')).toBeVisible()
})
