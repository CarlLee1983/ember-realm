import { expect, test } from '@playwright/test'
import { emptyHotbar, openGame, snapshotOf } from './support'

const storageKey = 'ember-realm:save'

/** 3 級劍士（力 14、敏 10、體 12、智 8）：攻擊 17、防禦 8（含皮背心）、命中 23、迴避 10。 */
const save = {
  version: 1,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', level: 3, highestLevel: 3, exp: 7, unspentPoints: 0, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8 } },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: {
    gold: 12,
    pack: [
      { itemId: 'rusty-sword', quantity: 1 },
      { itemId: 'cinder-blade', quantity: 1 },
      { itemId: 'ash-shell', quantity: 3 },
    ],
    equipment: { weapon: null, armor: 'leather-vest' },
  },
  storage: [],
  hotbar: emptyHotbar,
  groundItems: [],
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(save)] as const)
  await page.reload()
  await openGame(page)
  await page.keyboard.press('KeyI')
})

test('背包視窗列出道具、重量與金幣；穿上前顯示新舊數值比較', async ({ page }) => {
  const inventory = page.getByRole('dialog', { name: '背包' })

  await expect(page.getByTestId('inventory-gold')).toHaveText('12')
  await expect(page.getByTestId('inventory-weight')).toHaveText('18 / 90（20.0%）')
  await expect(inventory.getByTestId('pack-item')).toHaveText([/生鏽短劍.*武器.*重 4.*攻擊 17 → 19（\+2）/, /餘燼長劍.*武器.*重 6.*攻擊 17 → 24（\+7）.*命中 23 → 26（\+3）/, /灰燼甲殼 ×3.*雜物.*重 3/])
  await expect(inventory.getByTestId('slot-armor')).toHaveText(/皮背心/)
  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/（空）/)
})

test('穿上武器後數值改變、比較改以新武器為準；卸下後回到原本', async ({ page }) => {
  const inventory = page.getByRole('dialog', { name: '背包' })

  await inventory.getByRole('button', { name: '穿上生鏽短劍' }).click()

  expect((await snapshotOf(page)).character?.derived).toMatchObject({ attack: 19, defense: 8 })
  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/生鏽短劍/)
  await expect(inventory.getByTestId('pack-item')).toHaveText([/餘燼長劍.*攻擊 19 → 24（\+5）.*命中 23 → 26（\+3）/, /灰燼甲殼 ×3/])
  expect(await page.evaluate(() => window.__ember!.messages().at(-1))).toBe('你穿上了生鏽短劍')

  await inventory.getByRole('button', { name: '卸下武器' }).click()

  expect((await snapshotOf(page)).character?.derived).toMatchObject({ attack: 17, defense: 8 })
  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/（空）/)
  await expect(inventory.getByTestId('pack-item')).toHaveCount(3)
})

test('丟棄：道具離開背包、掉在角色腳下，重量減少', async ({ page }) => {
  const inventory = page.getByRole('dialog', { name: '背包' })

  await inventory.getByRole('button', { name: '丟棄灰燼甲殼' }).click()

  await expect(inventory.getByTestId('pack-item').filter({ hasText: '灰燼甲殼' })).toHaveText(/×2/)
  await expect(page.getByTestId('inventory-weight')).toHaveText('17 / 90（18.9%）')
  const { groundItems, player } = await snapshotOf(page)
  expect(groundItems.map(item => ({ x: item.x, y: item.y, loot: item.loot }))).toEqual([
    { x: player.x, y: player.y, loot: { kind: 'item', itemId: 'ash-shell', name: '灰燼甲殼', rarity: 'common', quantity: 1 } },
  ])
})
