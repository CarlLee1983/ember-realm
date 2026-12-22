import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { clickTile, emptyHotbar, loadSave, worldPoint, clickNpc, snapshotOf, noGear, starterSkills } from './support'

/** 站在城鎮出生點的 1 級守爐衛，帶 50 金幣與 3 個灰燼甲殼；商人、倉庫管理員、守衛都在步行距離內。 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: { gold: 50, pack: [{ itemId: 'ash-shell', quantity: 3 }], ...noGear },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: emptyHotbar,
  companions: [],
  form: null,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
}

test.beforeEach(async ({ page }) => {
  await loadSave(page, save)
})

test('點商人走過去、買一瓶 HP 藥水：金幣減少，藥水進背包視窗；賣掉灰燼甲殼換金幣', async ({ page }) => {
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await expect(shop).toBeVisible()
  const stock = shop.getByTestId('stock-item')
  await expect(stock).toHaveCount(71)
  const listed = [
    [0, 'HP 藥水', '30'],
    [1, '強效 HP 藥水', '90'],
    [2, 'MP 藥水', '30'],
    [3, '強效 MP 藥水', '90'],
    [4, '回城卷軸', '60'],
    [5, '爐邊麵餅', '8'],
    [6, '煙燻肉乾', '20'],
    [7, '武器強化卷軸', '500'],
    [8, '防具強化卷軸', '350'],
    [9, '屬性重置道具', '3,400'],
    [10, '生鏽短劍', '45'],
    [11, '鍛鐵長劍', '220'],
    [12, '皮背心', '50'],
    [31, '歸途戒指', '120'],
    [33, '灰燼箭', '2'],
    [34, '技能書：戰意燃燒', '150'],
    [35, '技能書：引火', '240'],
    [41, '技能書：迅影', '220'],
    [42, '技能書：三連刃', '220'],
    [43, '技能書：步影', '240'],
    [44, '技能書：燈戰意', '150'],
    [47, '技能書：喚燼焰靈', '200'],
    [48, '一階變身卷軸', '150'],
  ] as const
  for (const [index, name, price] of listed) {
    await expect(stock.nth(index)).toHaveAccessibleName(name)
    await expect(stock.nth(index)).toHaveText(price)
  }

  await shop.getByRole('button', { name: 'HP 藥水', exact: true }).click()
  await shop.getByRole('button', { name: '購買HP 藥水' }).click()

  await expect(shop.getByTestId('shop-gold')).toHaveText('20')
  const { inventory } = await snapshotOf(page)
  expect(inventory.gold).toBe(20)
  expect(inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'ash-shell', quantity: 3 }, { id: 'hp-potion', quantity: 1 }])
  expect(await page.evaluate(() => window.__ember!.messages().at(-1))).toBe('你花了 30 金幣買下 HP 藥水')

  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  await shop.getByRole('button', { name: '全選可售雜物' }).click()
  await shop.getByRole('button', { name: '賣出灰燼甲殼' }).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('23')

  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(bag.getByTestId('pack-item')).toHaveCount(1)
  await expect(bag.getByTestId('pack-item')).toHaveAccessibleName('HP 藥水')
  await expect(page.getByTestId('inventory-gold')).toHaveText('23')
})

test('金幣不足時購買被拒，視窗顯示原因、金幣不變', async ({ page }) => {
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '回城卷軸', exact: true }).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('50')
  const buy = shop.getByRole('button', { name: '購買回城卷軸' })
  await expect(buy).toBeDisabled()
  await expect(buy).toHaveAccessibleDescription('金幣不足，還差 10')
  expect((await snapshotOf(page)).inventory.gold).toBe(50)
})

test('倉庫管理員：存入的灰燼甲殼離開背包、不計負重，取出後回來', async ({ page }) => {
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault).toBeVisible()
  await expect(vault.getByTestId('storage-weight')).toHaveText('1.5 / 596（0.3%）')

  await vault.getByRole('button', { name: '選取全部數量' }).click()
  await vault.getByRole('button', { name: '存入灰燼甲殼' }).click()
  await vault.getByRole('button', { name: '取出', exact: true }).click()

  await expect(vault.getByTestId('storage-weight')).toHaveText('0 / 596（0.0%）')
  await expect(vault.getByTestId('withdraw-item')).toHaveText(/灰燼甲殼 ×3/)
  expect((await snapshotOf(page)).storage.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'ash-shell', quantity: 3 }])

  await expect(vault.getByTestId('storage-slots')).toHaveText('1 / 80')
  await expect(vault.getByTestId('storage-fee')).toContainText('50 金幣')

  await vault.getByRole('button', { name: '取出灰燼甲殼', exact: true }).click()
  await expect(vault.getByTestId('storage-weight')).toHaveText('0.5 / 596（0.1%）')
  expect((await snapshotOf(page)).inventory.gold).toBe(0)

  await expect(vault.getByRole('status')).toHaveText('已取出 灰燼甲殼 ×1')
  await expect(vault).toContainText('下次取出　金幣不足，還差 50')
  await expect(vault).not.toContainText('0 → -50')
  await expect(vault.getByTestId('storage-broke')).toHaveText('金幣不足，還差 50')
  await expect(vault.getByRole('button', { name: '取出灰燼甲殼', exact: true })).toBeDisabled()
  await page.setViewportSize({width:960, height:540})
  await page.keyboard.press('KeyC')
  await expect(page.getByRole('dialog', { name: '角色資訊' })).toBeVisible()
  await expect(vault.getByRole('status')).toBeInViewport({ ratio: 1 })
  await expect(vault.getByTestId('storage-broke')).toBeInViewport({ ratio: 1 })
  await vault.getByRole('button', { name: '增加數量' }).click()
  await expect(vault.getByRole('status')).toHaveText('金幣不足，還差 50')
  await expect(vault.getByTestId('storage-broke')).toHaveText('金幣不足，還差 50')
  await expect(vault).toContainText('背包 1 → 3')
})

test('守衛：走過去出現對話框，指引往地城的方向', async ({ page }) => {
  await clickNpc(page, 'guard')

  const dialogue = page.getByRole('dialog', { name: '對話' })
  await expect(dialogue).toBeVisible()
  await expect(dialogue.getByTestId('dialogue-line')).toContainText('繼續往南才是地城')
})

test('走開之後商店視窗自己關閉', async ({ page }) => {
  await clickNpc(page, 'merchant')
  await expect(page.getByRole('dialog', { name: '商店' })).toBeVisible()

  await clickTile(page, await worldPoint(page, 'town', { x: 11, y: 4 }))

  await expect(page.getByRole('dialog', { name: '商店' })).toBeHidden()
})
