import { expect, test } from '@playwright/test'

test('administrator login is a responsive restricted archive entry', async ({ page }, testInfo) => {
  await page.goto('/admin/login')
  await page.waitForFunction(() => Boolean(
    (document.querySelector('#__nuxt') as Element & { __vue_app__?: unknown })?.__vue_app__
  ))

  await expect(page.getByRole('heading', { name: '关系档案 受限入口' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '管理员登录' })).toBeVisible()
  await expect(page.getByLabel('邮箱')).toHaveAttribute('autocomplete', 'username')
  await expect(page.getByLabel('密码')).toHaveAttribute('autocomplete', 'current-password')

  const contextBox = await page.locator('.archive-context').boundingBox()
  const sheetBox = await page.locator('.login-sheet').boundingBox()
  expect(contextBox).not.toBeNull()
  expect(sheetBox).not.toBeNull()

  if (testInfo.project.name !== 'chromium-desktop') {
    expect(sheetBox!.y).toBeGreaterThan(contextBox!.y + contextBox!.height - 2)
  } else {
    expect(sheetBox!.x).toBeGreaterThan(contextBox!.x + contextBox!.width - 2)
  }

  const hasHorizontalOverflow = await page.evaluate(() => (
    document.documentElement.scrollWidth > document.documentElement.clientWidth
  ))
  expect(hasHorizontalOverflow).toBe(false)

  const titleBox = await page.getByRole('heading', { name: '关系档案 受限入口' }).boundingBox()
  expect(titleBox).not.toBeNull()
  expect(titleBox!.x).toBeGreaterThanOrEqual(contextBox!.x)
  expect(titleBox!.x + titleBox!.width).toBeLessThanOrEqual(contextBox!.x + contextBox!.width + 1)

  await page.getByLabel('邮箱').fill('unknown@example.com')
  await page.getByLabel('密码').fill('not-the-password')
  await page.getByRole('button', { name: '进入关系档案' }).click()

  await expect(page.getByRole('alert')).toHaveText('无法登录，请检查凭据后重试。')
})
