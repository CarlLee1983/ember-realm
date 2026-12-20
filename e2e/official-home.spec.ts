import { expect, test } from '@playwright/test'

test('頁首、書內搜尋和前後頁共用同一個查詢', async ({ page }) => {
  await page.goto('/official.html')
  const search = page.getByRole('searchbox', { name: '全站圖鑑搜尋' })
  const query = page.getByRole('searchbox', { name: '搜尋圖鑑', exact: true })
  for (const term of ['地獄犬', '織網蛛']) {
    await search.fill(term)
    await search.press('Enter')
    await expect(query).toHaveValue(term)
  }
  await page.goBack()
  await expect(query).toHaveValue('地獄犬')
  await expect(search).toHaveValue('地獄犬')
  await page.goForward()
  await expect(search).toHaveValue('織網蛛')
  await query.fill('灰鬃狼人')
  await expect(search).toHaveValue('灰鬃狼人')
  await page.locator('.realm-mark').click()
  await expect(search).toHaveValue('')
})

test('官網首屏可直接開始遊戲，也能開啟圖鑑後返回故事', async ({ page }) => {
  await page.goto('/official.html')
  const home = page.getByRole('region', { name: '餘燼之地', exact: true })
  await expect(home.getByRole('link', { name: '開始遊戲' })).toHaveAttribute('href', '/')
  await home.getByRole('link', { name: '探索圖鑑' }).click()
  await expect(page).toHaveURL(/#book(?:\/.*)?$/)
  await expect(home).toBeHidden()
  await page.getByRole('banner').getByRole('link', { name: '世界故事' }).click()
  await expect(page.getByRole('heading', { name: '世界故事' })).toBeInViewport()
  await expect(page.getByRole('region', { name: '世界故事' })).toContainText('引燈港')
  await page.getByRole('link', { name: '查看任務圖鑑' }).click()
  await expect(page).toHaveURL(/#book\/quests$/)
})

test('手機首屏保留搜尋與兩個入口，選取章節後收起導覽', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/official.html')
  await expect(page.getByRole('searchbox', { name: '全站圖鑑搜尋' })).toBeInViewport()
  const home = page.getByRole('region', { name: '餘燼之地', exact: true })
  for (const name of ['開始遊戲', '探索圖鑑']) {
    await expect(home.getByRole('link', { name })).toBeInViewport({ ratio: 1 })
  }
  const menu = page.getByRole('button', { name: '導覽選單' })
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('link', { name: '世界故事', exact: true }).click()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('heading', { name: '世界故事' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
