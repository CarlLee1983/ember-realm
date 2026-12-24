import { expect, test, type Page } from '@playwright/test'
import { landing, nextTo } from '../src/core/test-places'
import { loadSave, wardenSave } from './support'

const hud = (page: Page) => page.evaluate(() => window.__ember!.hud())

test('褐鬃蠻妖重砸前在地面標出範圍', async ({ page }) => {
  await loadSave(page, wardenSave({ player: nextTo('foundry', 'brown-mane-brute') }))
  await page.evaluate(() => window.__ember!.forceRandom(0))
  // 紅圈只在前搖的那一秒看得到，要密集地查；等到第一次出招後才開始查格子會剛好錯過。
  await expect.poll(async () => (await hud(page)).warning.tiles.length, { timeout: 30_000, intervals: [100] }).toBeGreaterThan(0)
  expect((await hud(page)).warning.started).toBeGreaterThan(0)
})

test('圖鑑與官網看得到褐鬃蠻妖的圖與獵場', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'foundry', ...landing('dungeon', 'foundry') } }))
  await page.keyboard.press('b')
  const book = page.getByRole('dialog', { name: '餘燼之地圖鑑' })
  await book.getByRole('searchbox').fill('褐鬃蠻妖')
  await book.getByRole('button', { name: /^褐鬃蠻妖/ }).click()
  await expect(book).toContainText('廢爐鍛坊 25 隻')
  await expect(book).toContainText('掄棒重砸')
  await book.getByRole('button', { name: '看動作' }).click()
  const preview = book.getByRole('region', { name: '褐鬃蠻妖動作預覽' })
  await expect(preview.getByRole('img', { name: '褐鬃蠻妖' })).toBeVisible()
  await expect(preview.getByText(/缺圖改用原版/)).toBeHidden()
  await page.goto('/official.html#book/monsters')
  await page.getByRole('searchbox', { name: '搜尋圖鑑', exact: true }).fill('褐鬃蠻妖')
  await page.getByRole('navigation', { name: '查詢結果' }).getByRole('link', { name: '褐鬃蠻妖', exact: true }).click()
  await expect(page.locator('#archive article')).toContainText('廢爐鍛坊 25 隻')
})
