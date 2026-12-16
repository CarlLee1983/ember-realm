import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { clickTile, emptyHotbar, openGame, snapshotOf, noGear, starterSkills } from './support'

const storageKey = 'ember-realm:save'

/** 站在城鎮出生點的 1 級劍士，帶 50 金幣與 3 個灰燼甲殼；商人、倉庫管理員、守衛都在步行距離內。 */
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
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(save)] as const)
  await page.reload()
  await openGame(page)
  // 場景跑過幾幀之後鏡頭才就位，點擊座標換算才準。
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
})

/** 點 NPC 所在的格子（NPC 站著不動，位置取自核心快照）。 */
async function clickNpc(page: Parameters<typeof clickTile>[0], id: string) {
  const npc = (await snapshotOf(page)).npcs.find(other => other.id === id)
  if (!npc) throw new Error(`城鎮沒有 NPC ${id}`)
  await clickTile(page, npc)
}

test('點商人走過去、買一瓶 HP 藥水：金幣減少，藥水進背包視窗；賣掉灰燼甲殼換金幣', async ({ page }) => {
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await expect(shop).toBeVisible()
  const stock = shop.getByTestId('stock-item')
  await expect(stock).toHaveCount(48)
  const head = [/^HP 藥水.*30 金幣/, /強效 HP 藥水.*90 金幣/, /^MP 藥水.*30 金幣/, /強效 MP 藥水.*90 金幣/, /回城卷軸.*60 金幣/, /爐邊麵餅.*8 金幣/, /煙燻肉乾.*20 金幣/, /武器強化卷軸.*500 金幣/, /防具強化卷軸.*350 金幣/, /屬性重置道具.*3,?400 金幣/, /生鏽短劍.*45 金幣/, /鍛鐵長劍.*220 金幣/, /皮背心.*50 金幣/]
  for (const [index, text] of head.entries()) await expect(stock.nth(index)).toHaveText(text)
  await expect(stock.nth(32)).toHaveText(/灰燼箭.*彈藥.*2 金幣/)
  await expect(stock.nth(33)).toHaveText(/技能書：戰意燃燒.*消耗品.*150 金幣/)
  await expect(stock.nth(34)).toHaveText(/技能書：引火.*消耗品.*240 金幣/)
  await expect(stock.nth(40)).toHaveText(/技能書：迅影.*消耗品.*220 金幣/)
  await expect(stock.nth(41)).toHaveText(/技能書：三連刃.*消耗品.*220 金幣/)
  await expect(stock.nth(42)).toHaveText(/技能書：步影.*消耗品.*240 金幣/)
  await expect(stock.nth(43)).toHaveText(/技能書：燈戰意.*消耗品.*150 金幣/)
  await expect(stock.nth(46)).toHaveText(/技能書：喚燼焰靈.*消耗品.*200 金幣/)
  await expect(stock.last()).toHaveText(/一階變身卷軸.*消耗品.*150 金幣/)

  await shop.getByRole('button', { name: '購買HP 藥水' }).click()

  await expect(shop.getByTestId('shop-gold')).toHaveText('20')
  const { inventory } = await snapshotOf(page)
  expect(inventory.gold).toBe(20)
  expect(inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'ash-shell', quantity: 3 }, { id: 'hp-potion', quantity: 1 }])
  expect(await page.evaluate(() => window.__ember!.messages().at(-1))).toBe('你花了 30 金幣買下 HP 藥水')

  await shop.getByRole('button', { name: '全部賣出灰燼甲殼' }).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('23')

  await page.keyboard.press('KeyI')
  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(bag.getByTestId('pack-item')).toHaveText([/HP 藥水/])
  await expect(page.getByTestId('inventory-gold')).toHaveText('23')
})

test('金幣不足時購買被拒，視窗顯示原因、金幣不變', async ({ page }) => {
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '購買回城卷軸' }).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('50')
  await shop.getByRole('button', { name: '購買回城卷軸' }).click()

  await expect(shop.getByRole('status')).toHaveText('金幣不足')
  expect((await snapshotOf(page)).inventory.gold).toBe(50)
})

test('倉庫管理員：存入的灰燼甲殼離開背包、不計負重，取出後回來', async ({ page }) => {
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault).toBeVisible()
  await expect(vault.getByTestId('storage-weight')).toHaveText('3 / 90（3.3%）')

  await vault.getByRole('button', { name: '全部存入灰燼甲殼' }).click()

  await expect(vault.getByTestId('storage-weight')).toHaveText('0 / 90（0.0%）')
  await expect(vault.getByTestId('withdraw-item')).toHaveText(/灰燼甲殼 ×3/)
  expect((await snapshotOf(page)).storage.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'ash-shell', quantity: 3 }])

  await expect(vault.getByTestId('storage-slots')).toHaveText('1 / 80')
  await expect(vault.getByTestId('storage-fee')).toContainText('50 金幣')

  await vault.getByRole('button', { name: '取出灰燼甲殼', exact: true }).click()
  await expect(vault.getByTestId('storage-weight')).toHaveText('1 / 90（1.1%）')
  expect((await snapshotOf(page)).inventory.gold).toBe(0)

  await expect(vault.getByTestId('storage-broke')).toHaveText('金幣不足 50，無法領取')
  await expect(vault.getByRole('button', { name: '取出灰燼甲殼', exact: true })).toBeDisabled()
})

test('守衛：走過去出現對話框，指引往地城的方向', async ({ page }) => {
  await clickNpc(page, 'guard')

  const dialogue = page.getByRole('dialog', { name: '對話' })
  await expect(dialogue).toBeVisible()
  await expect(dialogue.getByTestId('dialogue-line')).toContainText('地城在野外的最南端')
})

test('走開之後商店視窗自己關閉', async ({ page }) => {
  await clickNpc(page, 'merchant')
  await expect(page.getByRole('dialog', { name: '商店' })).toBeVisible()

  await clickTile(page, { x: 11, y: 4 })

  await expect(page.getByRole('dialog', { name: '商店' })).toBeHidden()
})
