import { expect, test } from '@playwright/test'

const fixture = {
  slug: 'e2e-public-graph',
  title: 'E2E 星图档案',
  character: '林澈',
  relationship: '共同追查信号'
}

test('reading progress uses an accessible Nuxt UI slider', async ({ page }) => {
  await page.goto(`/works/${fixture.slug}`)

  await expect(page.locator('[data-fixed-reading] [data-slot="thumb"]')).toBeVisible({ timeout: 20_000 })
  const progressSlider = page.getByRole('slider', { name: '阅读进度' })
  await expect(progressSlider).toBeVisible()
  await expect(progressSlider).toHaveAttribute('data-slot', 'thumb')
  await expect(page.locator('input[type="range"]')).toHaveCount(0)
  await expect(page.getByRole('slider', { name: 'Thumb' })).toHaveCount(0)

  await progressSlider.focus()
  await progressSlider.press('ArrowRight')
  await expect(page.locator('[data-control-summary]')).toContainText('进度 2')
  await page.locator('[data-character-search]').click()
  const characterSearch = page.getByPlaceholder('搜索人物…')
  await expect(characterSearch).toBeVisible()
  await characterSearch.fill('林')
  await expect(page.getByRole('menuitem', { name: new RegExp(fixture.character) })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('[data-faction-filter]').click()
  const factionFilter = page.getByRole('group', { name: '阵营' })
  await expect(factionFilter.getByRole('checkbox', { name: '信号小组' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('[data-relationship-filter]').click()
  const relationshipFilter = page.getByRole('group', { name: '关系' })
  await expect(relationshipFilter.getByRole('checkbox', { name: '朋友' })).toBeVisible()
})

test('catalogue to accessible graph details remains spoiler-safe', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '关系档案索引' })).toBeVisible()
  await page.getByRole('link', { name: new RegExp(fixture.title) }).click()

  await expect(page).toHaveURL(new RegExp(`/works/${fixture.slug}`))
  await expect(page.getByRole('heading', { level: 1, name: fixture.title })).toBeVisible()
  await expect(page.locator('[data-control-summary]')).toContainText('进度 1')
  await expect(page.locator('[data-graph-details]')).toHaveCount(0)
  await expect(page.locator('main > header')).toHaveCount(0)
  await expect(page.locator('[data-workspace-back]')).toBeVisible()
  await expect(page.locator('[data-fixed-information]')).toBeVisible()
  await expect(page.locator('[data-fixed-reading]')).toBeVisible()
  await expect(page.locator('[data-fixed-display]')).toBeVisible()
  await expect(page.locator('[data-content-exploration]')).toBeVisible()
  await expect(page.locator('[data-character-search]')).toBeVisible()
  await expect(page.locator('[data-exploration-toggle]')).toHaveCount(0)

  const graph = page.locator('[data-relationship-graph]')
  await expect(graph).toBeVisible()
  await expect(graph.locator('canvas')).not.toHaveCount(0)

  const canvas = page.locator('[data-workspace-canvas]')
  const shell = page.locator('.relationship-graph-shell')
  const [canvasBox, shellBox, graphBox] = await Promise.all([
    canvas.boundingBox(),
    shell.boundingBox(),
    graph.boundingBox()
  ])
  expect(canvasBox).not.toBeNull()
  expect(shellBox).not.toBeNull()
  expect(graphBox).not.toBeNull()
  if (!canvasBox || !shellBox || !graphBox) throw new Error('Expected rendered graph geometry')

  const sizeTolerance = 2
  expect(Math.abs(shellBox.height - canvasBox.height)).toBeLessThanOrEqual(sizeTolerance)
  expect(Math.abs(graphBox.height - canvasBox.height)).toBeLessThanOrEqual(sizeTolerance)
  expect(Math.abs(shellBox.width - canvasBox.width)).toBeLessThanOrEqual(sizeTolerance)
  expect(Math.abs(graphBox.width - canvasBox.width)).toBeLessThanOrEqual(sizeTolerance)

  await graph.evaluate((element) => { element.setAttribute('data-e2e-instance', 'stable') })
  const progressSlider = page.getByRole('slider', { name: '阅读进度' })
  await expect(page.getByRole('slider', { name: 'Thumb' })).toHaveCount(0)
  await progressSlider.focus()
  await progressSlider.press('ArrowRight')
  await expect(page.locator('[data-control-summary]')).toContainText('进度 2')
  await expect(graph).toHaveAttribute('data-e2e-instance', 'stable')

  await page.locator('[data-view-list]').click()
  const listHeading = page.getByRole('heading', { name: '当前可见关系索引' })
  await expect(listHeading).toBeVisible()
  const [toolbarBox, listHeaderBox] = await Promise.all([
    page.locator('[data-workspace-rail]').boundingBox(),
    listHeading.locator('..').boundingBox()
  ])
  expect(toolbarBox).not.toBeNull()
  expect(listHeaderBox).not.toBeNull()
  if (!toolbarBox || !listHeaderBox) throw new Error('Expected toolbar and list header geometry')
  expect(listHeaderBox.y).toBeGreaterThanOrEqual(toolbarBox.y + toolbarBox.height)
  const characterButton = page.getByRole('button', { name: `查看人物 ${fixture.character} 的详情` })
  await characterButton.focus()
  await characterButton.press('Enter')
  const details = page.locator('[data-graph-details]')
  await expect(details).toContainText(fixture.character)
  await expect(details).toContainText('巡查员')
  await expect(page.getByRole('heading', { name: new RegExp(`人物档案.*${fixture.character}`) })).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(characterButton).toBeFocused()
  const relationshipButton = page.getByRole('button', {
    name: new RegExp(`查看 ${fixture.character} 与 周砚 的关系`)
  })
  await relationshipButton.focus()
  await relationshipButton.press('Enter')
  await expect(details).toContainText(fixture.relationship)
  await expect(details).toContainText('当前公开版本尚未提供可核验来源')
  await expect(details.locator('a')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.getByRole('button', { name: '关闭详情' }).click()
  await expect(relationshipButton).toBeFocused()
  await page.getByRole('button', { name: '查看完整关系' }).click()
  await expect(page.getByRole('dialog')).toContainText('确认显示完整关系？')
  await expect(page.locator('[data-control-summary]')).toContainText('进度 2')
  await page.getByRole('button', { name: '确认显示全部' }).click()
  await expect(page.locator('[data-control-summary]')).toContainText('完整关系')
})

test('missing work keeps the public dossier shell', async ({ page }) => {
  await page.goto('/works/e2e-missing-work')

  await expect(page.getByRole('heading', { level: 1, name: '作品关系档案' })).toBeVisible()
  await expect(page.getByText('没有找到这部公开作品')).toBeVisible()
  await expect(page.getByRole('link', { name: '返回作品目录' })).toBeVisible()
})
