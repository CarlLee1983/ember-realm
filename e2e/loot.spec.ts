import { expect, test } from '@playwright/test'
import { clickGroundItem, defeatNearestMonster, enterField, snapshotOf } from './support'

test('擊殺甲蟲後撿起掉落的灰燼甲殼與金幣：訊息欄、背包視窗與金幣都反映出來', async ({ page }) => {
  await enterField(page)
  await defeatNearestMonster(page)

  const { groundItems } = await snapshotOf(page)
  const shell = groundItems.find(item => item.loot.kind === 'item' && item.loot.itemId === 'ash-shell')
  const coins = groundItems.find(item => item.loot.kind === 'gold')
  if (!shell || coins?.loot.kind !== 'gold') throw new Error('甲蟲必掉灰燼甲殼與金幣')

  await clickGroundItem(page, shell.id)
  await expect.poll(async () => (await snapshotOf(page)).inventory.pack.map(entry => entry.item.id), { timeout: 15_000 }).toEqual(['hp-potion', 'mp-potion', 'return-scroll', 'ash-shell'])
  await clickGroundItem(page, coins.id)
  await expect.poll(async () => (await snapshotOf(page)).inventory.gold, { timeout: 15_000 }).toBe(coins.loot.amount)

  const after = await snapshotOf(page)
  expect(after.groundItems.some(item => item.id === shell.id || item.id === coins.id)).toBe(false)
  const messages = await page.evaluate(() => window.__ember!.messages())
  expect(messages).toContain('你撿起了灰燼甲殼')
  expect(messages).toContain(`你撿起了金幣 ×${coins.loot.amount}`)

  await page.keyboard.press('KeyI')
  const inventory = page.getByRole('dialog', { name: '背包' })
  await expect(inventory.getByTestId('pack-item').filter({ hasText: '灰燼甲殼' })).toHaveCount(1)
  await expect(page.getByTestId('inventory-gold')).toHaveText(String(coins.loot.amount))
  await expect(page.getByTestId('inventory-weight')).toHaveText('5 / 90（5.6%）')
})
