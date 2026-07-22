import { expect, test } from '@playwright/test'

import { e2eAdministrator } from './test-database'

const snapshot = {
  schemaVersion: 1,
  work: {
    slug: 'e2e-admin-versioning-v1',
    title: 'E2E 版本档案',
    description: '用于验证首次发布闭环的虚构作品。',
    unitType: 'episode',
    totalUnits: 3
  },
  factions: [{
    key: 'watchers',
    name: '观测组',
    description: '追踪城市异常信号。',
    order: 1
  }],
  characters: [
    {
      key: 'lan',
      name: '岚',
      aliases: [],
      summary: '负责记录信号变化。',
      factionKey: 'watchers',
      importance: 3,
      introducedAt: 1,
      revealedAt: 1,
      order: 1
    },
    {
      key: 'he',
      name: '禾',
      aliases: [],
      summary: '协助破解广播内容。',
      factionKey: 'watchers',
      importance: 2,
      introducedAt: 1,
      revealedAt: 1,
      order: 2
    }
  ],
  relationships: [{
    key: 'lan:friend:he',
    sourceKey: 'lan',
    targetKey: 'he',
    type: 'friend',
    label: '共同追踪信号',
    directed: false,
    strength: 2,
    activeFrom: 1,
    revealedAt: 1,
    order: 1
  }],
  sources: [],
  evidence: [],
  layouts: {
    faction: { positions: { lan: { x: 50, y: 80 }, he: { x: 220, y: 80 } } },
    free: { positions: { lan: { x: 100, y: 140 }, he: { x: 280, y: 180 } } }
  }
}

test('administrator publishes a complete V1 and public readers receive it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'V1 mutation runs once on desktop')
  test.setTimeout(90_000)

  await page.goto('/admin/login')
  await page.waitForFunction(() => Boolean(
    (document.querySelector('#__nuxt') as Element & { __vue_app__?: unknown })?.__vue_app__
  ))
  await page.getByLabel('邮箱').fill(e2eAdministrator.email)
  await page.getByLabel('密码').fill(e2eAdministrator.password)
  await page.getByRole('button', { name: '进入关系档案' }).click()
  await expect(page).toHaveURL(/\/admin\/works$/)
  await expect(page.getByRole('heading', { name: '作品档案' })).toBeVisible()

  await page.getByRole('link', { name: '新建作品档案' }).click()
  await page.getByLabel('作品名称').fill('E2E 版本档案')
  await page.getByLabel('公开链接标识').fill(snapshot.work.slug)
  await page.getByLabel('总篇幅').fill('3')
  await page.getByRole('button', { name: '建立 V1 草稿' }).click()
  await expect(page).toHaveURL(/\/admin\/works\/.+\/revisions\/.+/)

  await page.getByLabel('粘贴完整目标快照').fill(JSON.stringify(snapshot, null, 2))
  await page.getByRole('button', { name: '预览变更' }).click()
  await expect(page.getByText('替换清单')).toBeVisible()
  await expect(page.getByText('人工关系尚未关联来源').first()).toBeVisible()
  await page.getByLabel('我已阅读：人工关系尚未关联来源').check()
  await page.getByRole('button', { name: '确认写入草稿' }).click()
  await expect(page.getByText('内容锁').locator('..').getByText('#2')).toBeVisible()

  await page.getByRole('button', { name: '重新校验' }).click()
  await expect(page.getByText('当前内容无阻断项')).toBeVisible()
  await page.getByRole('button', { name: '提交审核' }).click()
  await expect(page.getByText('审核中').first()).toBeVisible()
  await page.getByLabel('发布前确认：人工关系尚未关联来源').check()
  await page.getByRole('button', { name: '发布 v1' }).click()

  await expect(page).toHaveURL(new RegExp(`/works/${snapshot.work.slug}(?:\\?.*)?$`))
  await expect(page.getByRole('heading', { name: snapshot.work.title })).toBeVisible()
  const graphResponse = await page.request.get(`/api/works/${snapshot.work.slug}/graph`)
  expect(graphResponse.status()).toBe(200)
  const graph = await graphResponse.json()
  expect(graph.revision).toMatchObject({ version: 1 })
  expect(graph.characters.map((character: { name: string }) => character.name)).toEqual(['岚', '禾'])

  await page.goto('/admin/works')
  const workRow = page.getByRole('listitem').filter({ hasText: snapshot.work.title })
  await expect(workRow.getByText('当前发布 v1')).toBeVisible()
  await workRow.getByRole('button', { name: '基于 v1 创建草稿' }).click()
  await expect(page).toHaveURL(/\/admin\/works\/.+\/revisions\/.+/)
  await expect(page.getByText('编辑中草稿 · v2')).toBeVisible()

  const v2Snapshot = {
    ...snapshot,
    relationships: snapshot.relationships.map(relationship => ({
      ...relationship,
      label: 'V2：共同破解信号'
    }))
  }
  await page.getByLabel('粘贴完整目标快照').fill(JSON.stringify(v2Snapshot, null, 2))
  await page.getByRole('button', { name: '预览变更' }).click()
  await expect(page.getByText('关系').locator('..').getByText('修改 1')).toBeVisible()
  await page.getByLabel('我已阅读：人工关系尚未关联来源').check()
  await page.getByRole('button', { name: '确认写入草稿' }).click()

  const stillV1Response = await page.request.get(`/api/works/${snapshot.work.slug}/graph`)
  const stillV1Graph = await stillV1Response.json()
  expect(stillV1Graph.revision).toMatchObject({ version: 1 })
  expect(stillV1Graph.relationships[0].label).toBe('共同追踪信号')

  await expect(page.getByText('相对 v1')).toBeVisible()
  await page.getByRole('button', { name: '重新校验' }).click()
  await page.getByRole('button', { name: '提交审核' }).click()
  await expect(page.getByText('审核中').first()).toBeVisible()
  await page.getByLabel('发布前确认：人工关系尚未关联来源').check()
  await page.getByRole('button', { name: '发布 v2' }).click()
  await expect(page).toHaveURL(new RegExp(`/works/${snapshot.work.slug}(?:\\?.*)?$`))

  const v2GraphResponse = await page.request.get(`/api/works/${snapshot.work.slug}/graph`)
  const v2Graph = await v2GraphResponse.json()
  expect(v2Graph.revision).toMatchObject({ version: 2 })
  expect(v2Graph.relationships[0].label).toBe('V2：共同破解信号')

  await page.goto('/admin/works')
  await expect(page.getByText('当前发布 v2')).toBeVisible()
  await expect(page.getByText('1 个历史版本')).toBeVisible()
  await page.getByRole('link', { name: '当前发布 v2' }).click()
  await expect(page.getByText('这个版本已经锁定')).toBeVisible()
  await page.getByRole('link', { name: /v1.*历史版本/ }).click()
  await expect(page.getByText('历史版本 · v1')).toBeVisible()
  await expect(page.getByText('这个版本已经锁定')).toBeVisible()
  await expect(page.getByLabel('粘贴完整目标快照')).toHaveCount(0)
})
