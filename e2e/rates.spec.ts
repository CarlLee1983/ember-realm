import { expect, test } from '@playwright/test'
import { enterSelectedCharacter, defeatNearestMonster, enterField, snapshotOf, useBaseRates } from './support'

async function openOptions(page: import('@playwright/test').Page) {
  await page.keyboard.press('KeyO')
  return page.getByRole('dialog', { name: '選項' })
}

test.beforeEach(async ({ page }) => {
  await enterField(page)
})

test('選項視窗列出三項倍率與休閒模式，新遊戲預設經驗 10、金幣 10、掉寶 3，下拉有 1、2、3、5、10、20、50 七段', async ({ page }) => {
  const options = await openOptions(page)

  await expect(options.getByLabel('經驗倍率')).toHaveValue('10')
  await expect(options.getByLabel('金幣倍率')).toHaveValue('10')
  await expect(options.getByLabel('掉寶倍率')).toHaveValue('3')
  await expect(options.getByLabel('休閒模式')).toBeVisible()
  await expect(options.getByLabel('經驗倍率').locator('option')).toHaveText(['1 倍', '2 倍', '3 倍', '5 倍', '10 倍', '20 倍', '50 倍'])
  expect((await snapshotOf(page)).rates).toEqual({ exp: 10, gold: 10, drop: 3 })
})

test('調高經驗倍率後擊殺同一種怪得到更多經驗（基礎 0.5，1 倍得 1，10 倍得 5）', async ({ page }) => {
  const messages = () => page.evaluate(() => window.__ember!.messages())
  await useBaseRates(page)
  // 兩次都指定種類：怪會遊走，打完第一隻後最近的未必還是同一種。
  await defeatNearestMonster(page, 'ash-beetle')
  await expect.poll(messages).toContain('獲得 1 點經驗')
  const options = await openOptions(page)

  await options.getByLabel('經驗倍率').selectOption({ value: '10' })
  await expect.poll(async () => (await snapshotOf(page)).rates.exp).toBe(10)
  await page.keyboard.press('KeyO')
  await defeatNearestMonster(page, 'ash-beetle')

  await expect.poll(messages).toContain('獲得 5 點經驗')
  expect((await snapshotOf(page)).character?.exp).toBe(6)
})

test('倍率隨存檔保存：調整後重新載入仍是調整後的值，「全部設為 1」一鍵還原', async ({ page }) => {
  const options = await openOptions(page)
  await options.getByLabel('掉寶倍率').selectOption({ value: '20' })
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ember-realm:adventure') ?? 'null')?.rates)).toEqual({ exp: 10, gold: 10, drop: 20 })

  await page.reload()
  await enterSelectedCharacter(page)
  const reopened = await openOptions(page)

  await expect(reopened.getByLabel('掉寶倍率')).toHaveValue('20')
  await reopened.getByRole('button', { name: '全部倍率設為 1' }).click()
  expect((await snapshotOf(page)).rates).toEqual({ exp: 1, gold: 1, drop: 1 })
  for (const label of ['經驗倍率', '金幣倍率', '掉寶倍率']) await expect(reopened.getByLabel(label)).toHaveValue('1')
})
