import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { emptyHotbar, openGame, snapshotOf, noGear, starterSkills } from './support'

const storageKey = 'ember-realm:save'

/** 3 級劍士（力 14、敏 10、體 12、智 8）：攻擊 17、防禦 8（含皮背心）、命中 23、迴避 10。 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 3, highestLevel: 3, exp: 7, unspentPoints: 0, essenceUsed: 0, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 } },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: {
    gold: 12,
    pack: [
      { itemId: 'rusty-sword', quantity: 1 },
      { itemId: 'cinder-blade', quantity: 1 },
      { itemId: 'ash-shell', quantity: 3 },
    ],
    equipment: { ...noGear.equipment, body: ['leather-vest'] }, ammo: null,
  },
  storage: [],
  learnedSkills: starterSkills,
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
  await expect(inventory.getByTestId('pack-item')).toHaveText([/生鏽短劍.*武器.*重 4.*近戰傷害 15 → 17（\+2）/, /餘燼長劍.*武器.*重 6.*近戰傷害 15 → 22（\+7）.*近戰命中 23 → 26（\+3）/, /灰燼甲殼 ×3.*雜物.*重 3/])
  await expect(inventory.getByTestId('slot-body')).toHaveText(/皮背心/)
  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/（空）/)
})

test('穿上武器後數值改變、比較改以新武器為準；卸下後回到原本', async ({ page }) => {
  const inventory = page.getByRole('dialog', { name: '背包' })

  await inventory.getByRole('button', { name: '穿上生鏽短劍' }).click()

  expect((await snapshotOf(page)).character?.derived).toMatchObject({ meleeDamage: 17, defense: 8 })
  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/生鏽短劍/)
  await expect(inventory.getByTestId('pack-item')).toHaveText([/餘燼長劍.*近戰傷害 17 → 22（\+5）.*近戰命中 23 → 26（\+3）/, /灰燼甲殼 ×3/])
  expect(await page.evaluate(() => window.__ember!.messages().at(-1))).toBe('你穿上了生鏽短劍')

  await inventory.getByRole('button', { name: '卸下武器' }).click()

  expect((await snapshotOf(page)).character?.derived).toMatchObject({ meleeDamage: 15, defense: 8 })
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

test('戒指有兩格、彈藥放專屬的彈藥欄：穿上、卸下都以整格或整疊進出', async ({ page }) => {
  const gearSave = { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'copper-ring', quantity: 1 }, { itemId: 'ash-signet', quantity: 1 }, { itemId: 'ash-arrow', quantity: 40 }] } }
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(gearSave)] as const)
  await page.reload()
  await openGame(page)
  await page.keyboard.press('KeyI')
  const inventory = page.getByRole('dialog', { name: '背包' })

  await inventory.getByRole('button', { name: '穿上銅戒指' }).click()
  await inventory.getByRole('button', { name: '穿上灰燼印戒' }).click()
  await inventory.getByRole('button', { name: '穿上灰燼箭' }).click()

  await expect(inventory.getByTestId('slot-ring-0')).toHaveText(/銅戒指/)
  await expect(inventory.getByTestId('slot-ring-1')).toHaveText(/灰燼印戒/)
  await expect(inventory.getByTestId('slot-ammo')).toHaveText(/灰燼箭 ×40/)
  await expect(inventory.getByTestId('pack-item')).toHaveCount(0)

  await inventory.getByRole('button', { name: '卸下彈藥' }).click()

  await expect(inventory.getByTestId('slot-ammo')).toHaveText(/（空）/)
  await expect(inventory.getByTestId('pack-item')).toHaveText([/灰燼箭 ×40.*彈藥/])
})
