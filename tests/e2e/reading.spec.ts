import { expect, test, type Page } from '@playwright/test'

const slug = 'e2e-public-graph'

async function chooseChapter(page: Page, id: string) {
  await expect(page.locator('[data-reading-workspace]')).toHaveAttribute('data-reading-ready', 'true')
  const mobile = page.getByRole('button', { name: '打开章节目录' })
  if (await mobile.isVisible()) {
    await mobile.click()
    await page.getByRole('dialog').locator(`[data-chapter-id="${id}"]`).click()
    await expect(page.getByRole('dialog')).not.toBeVisible()
  } else {
    await page.locator(`aside [data-chapter-id="${id}"]`).click()
  }
}

test('reading catalogue, URL chapters and opaque overlay work across screen sizes', async ({ page }, testInfo) => {
  const hydrationErrors: string[] = []
  page.on('console', message => {
    if (/hydration.*mismatch/i.test(message.text())) hydrationErrors.push(message.text())
  })
  await page.goto('/list')
  await page.getByRole('link', { name: /E2E 星图档案/ }).click()
  await expect(page).toHaveURL(`/list/${slug}`)
  await expect(page.locator('[data-reading-body]')).toContainText('第1章原文。')
  const graph = page.locator('[data-relationship-graph]')
  await expect(graph).toHaveAttribute('data-node-count', '0')

  await chooseChapter(page, 'chapter-3')
  await expect(page).toHaveURL(`/list/${slug}?chapter=chapter-3`)
  await expect(page.locator('[data-reading-body]')).toContainText('第3章原文。')
  await expect(graph).toHaveAttribute('data-node-count', '2')
  const body = page.locator('[data-reading-body]')
  await body.evaluate(element => { element.scrollTop = 150 })
  await graph.evaluate(element => element.setAttribute('data-reading-instance', 'preserved'))
  await page.getByRole('button', { name: '收起正文' }).click()
  await expect(body).not.toBeVisible()
  await expect(graph).toHaveAttribute('data-reading-instance', 'preserved')
  await page.getByRole('button', { name: '适应画布' }).click()
  await page.getByRole('button', { name: '放大关系图' }).click()
  await page.getByRole('button', { name: '展开正文' }).click()
  expect(await body.evaluate(element => element.scrollTop)).toBe(150)
  await page.screenshot({ path: testInfo.outputPath('reading-workspace.png') })
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)
  expect(hydrationErrors).toEqual([])
})

test('missing original text, direct links and unknown chapters retain the directory', async ({ page }) => {
  await page.goto(`/list/${slug}?chapter=chapter-4`)
  await expect(page.locator('[data-reading-body]')).toContainText('本章原文缺失')
  await page.reload()
  await expect(page.locator('[data-reading-body]')).toContainText('本章原文缺失')
  await page.goto(`/list/${slug}?chapter=unknown`)
  await expect(page.getByRole('alert')).toContainText('没有找到指定章节')
  await chooseChapter(page, 'chapter-1')
  await expect(page.locator('[data-reading-body]')).toContainText('第1章原文。')
})
