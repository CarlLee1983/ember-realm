import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { emptyHotbar, openGame, snapshotOf, noGear, starterSkills } from './support'

const storageKey = 'ember-realm:save'

/** 3 級劍士（力 14、敏 10、體 12、智 8）：攻擊 17、防禦 8（含皮背心）、命中 23、迴避 10。 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 3, highestLevel: 3, exp: 7, unspentPoints: 0, essenceUsed: 0, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: {
    gold: 12,
    pack: [
      { itemId: 'rusty-sword', quantity: 1 },
      { itemId: 'cinder-blade', quantity: 1 },
      { itemId: 'ash-shell', quantity: 3 },
    ],
    equipment: { ...noGear.equipment, body: [{ itemId: 'leather-vest', enhancement: 0 }] }, ammo: null,
  },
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
  await page.keyboard.press('KeyI')
})

test('背包視窗列出道具、重量與金幣；穿上前顯示新舊數值比較', async ({ page }) => {
  const inventory = page.getByRole('dialog', { name: '背包' })

  await expect(page.getByTestId('inventory-gold')).toHaveText('12')
  await expect(page.getByTestId('inventory-weight')).toHaveText('18 / 90（20.0%）')
  await expect(inventory.getByTestId('pack-item')).toHaveText([/生鏽短劍.*武器.*重 4.*近戰傷害 15 → 17（\+2）/, /餘燼長劍.*武器.*重 6.*近戰傷害 15 → 25（\+10）.*近戰命中 23 → 26（\+3）/, /灰燼甲殼 ×3.*雜物.*重 3/])
  await expect(inventory.getByTestId('slot-body')).toHaveText(/皮背心/)
  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/（空）/)
})

test('穿上武器後數值改變、比較改以新武器為準；卸下後回到原本', async ({ page }) => {
  const inventory = page.getByRole('dialog', { name: '背包' })

  await inventory.getByRole('button', { name: '穿上生鏽短劍' }).click()

  expect((await snapshotOf(page)).character?.derived).toMatchObject({ meleeDamage: 17, defense: 8 })
  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/生鏽短劍/)
  await expect(inventory.getByTestId('pack-item')).toHaveText([/餘燼長劍.*近戰傷害 17 → 25（\+8）.*近戰命中 23 → 26（\+3）/, /灰燼甲殼 ×3/])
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
    { x: player.x, y: player.y, loot: { kind: 'item', itemId: 'ash-shell', name: '灰燼甲殼', rarity: 'common', enhancement: 0, quantity: 1 } },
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

/** 站在城鎮、拿灰燼短弓（雙手武器）、彈藥欄 40 支箭的獵燼者。 */
const hunterSave = {
  ...save,
  character: { name: '阿箭', classId: 'ashhunter', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 88, mp: 44, attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  inventory: { gold: 0, pack: [{ itemId: 'wooden-buckler', quantity: 1 }], equipment: { ...noGear.equipment, weapon: [{ itemId: 'ash-bow', enhancement: 0 }], body: [{ itemId: 'leather-vest', enhancement: 0 }] }, ammo: { itemId: 'ash-arrow', quantity: 40 } },
  learnedSkills: ['precise-shot', 'cinder-arrow'],
}

test('裝備欄是人形排列：十格裝備（戒指兩格）加彈藥欄，頭在身體上、身體在腳上，武器與副手分在身體兩側', async ({ page }) => {
  const inventory = page.getByRole('dialog', { name: '背包' })
  const cells = inventory.getByTestId('equipment-doll').locator('[data-testid^="slot-"]')
  const box = async (id: string) => {
    const found = await inventory.getByTestId(id).boundingBox()
    if (!found) throw new Error(`畫面上沒有欄位 ${id}`)
    return found
  }

  await expect(cells).toHaveCount(11)
  const [head, body, feet, weapon, offhand, necklace, ring0, ring1, ammo] = await Promise.all(['slot-head', 'slot-body', 'slot-feet', 'slot-weapon', 'slot-offhand', 'slot-necklace', 'slot-ring-0', 'slot-ring-1', 'slot-ammo'].map(box))
  if (!head || !body || !feet || !weapon || !offhand || !necklace || !ring0 || !ring1 || !ammo) throw new Error('欄位缺漏')
  expect(head.y + head.height).toBeLessThanOrEqual(body.y + 1)
  expect(body.y + body.height).toBeLessThanOrEqual(feet.y + 1)
  expect(Math.abs(head.x - body.x)).toBeLessThan(2)
  expect(Math.abs(body.x - feet.x)).toBeLessThan(2)
  expect(weapon.x + weapon.width).toBeLessThanOrEqual(body.x + 1)
  expect(body.x + body.width).toBeLessThanOrEqual(offhand.x + 1)
  expect(Math.abs(weapon.y - body.y)).toBeLessThan(2)
  expect(Math.abs(offhand.y - body.y)).toBeLessThan(2)
  expect(necklace.x).toBeGreaterThan(body.x)
  expect(ring1.y).toBeGreaterThan(ring0.y)
  expect(ammo.x).toBeLessThan(body.x)
})

test('雙手武器在手上時副手格顯示被占用，沒有卸下按鈕；換成單手武器後副手格恢復可用', async ({ page }) => {
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(hunterSave)] as const)
  await page.reload()
  await openGame(page)
  await page.keyboard.press('KeyI')
  const inventory = page.getByRole('dialog', { name: '背包' })

  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/灰燼短弓/)
  await expect(inventory.getByTestId('slot-offhand')).toHaveText(/雙手武器占用/)
  await expect(inventory.getByTestId('slot-offhand')).toHaveClass(/occupied/)
  await expect(inventory.getByTestId('slot-offhand').getByRole('button')).toHaveCount(0)
  await expect(inventory.getByTestId('slot-ammo')).toHaveText(/灰燼箭 ×40/)

  await inventory.getByRole('button', { name: '卸下武器' }).click()

  await expect(inventory.getByTestId('slot-weapon')).toHaveText(/（空）/)
  await expect(inventory.getByTestId('slot-offhand')).toHaveText(/（空）/)
  await expect(inventory.getByTestId('slot-offhand')).not.toHaveClass(/occupied/)
  await inventory.getByRole('button', { name: '穿上木製圓盾' }).click()
  await expect(inventory.getByTestId('slot-offhand')).toHaveText(/木製圓盾/)
})

/** 3 級劍士：身上武器是 +3 蛾翼短刃（最低 12 級）、身體是皮背心；背包有 +6 生鏽短劍、餘燼長劍（最低 28 級）、普通與熾燃武器卷軸。 */
const enhancedSave = {
  ...save,
  inventory: {
    gold: 12,
    pack: [
      { itemId: 'rusty-sword', enhancement: 6, quantity: 1 },
      { itemId: 'cinder-blade', quantity: 1 },
      { itemId: 'weapon-enhance-scroll', quantity: 2 },
      { itemId: 'blaze-weapon-scroll', quantity: 1 },
    ],
    equipment: { ...noGear.equipment, weapon: [{ itemId: 'veil-fang', enhancement: 3 }], body: [{ itemId: 'leather-vest', enhancement: 0 }] },
    ammo: null,
  },
}

test('強化過的裝備：欄位與清單顯示「+N 名稱」、含強化的加成與下一階成功率；等級不足寫明最低等級；卷軸寫明類別、安全線與熾燃加幾階', async ({ page }) => {
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(enhancedSave)] as const)
  await page.reload()
  await openGame(page)
  await page.keyboard.press('KeyI')
  const inventory = page.getByRole('dialog', { name: '背包' })
  const row = (name: string) => inventory.getByTestId('pack-item').filter({ hasText: name })

  await expect(inventory.getByTestId('slot-weapon')).toContainText('+3 蛾翼短刃')
  await expect(inventory.getByTestId('slot-weapon').getByTestId('item-bonuses')).toHaveText('加成：武器攻擊 +9、武器命中 +4')
  await expect(inventory.getByTestId('slot-weapon').getByTestId('item-next-step')).toHaveText('下一階 +4：安全（必成功）')
  await expect(inventory.getByTestId('slot-body').getByTestId('item-next-step')).toHaveText('下一階 +1：安全（必成功）')
  await expect(row('+6 生鏽短劍').getByTestId('item-bonuses')).toHaveText('加成：武器攻擊 +8')
  await expect(row('+6 生鏽短劍').getByTestId('item-next-step')).toHaveText('下一階 +7：成功率 45%')
  await expect(row('+6 生鏽短劍').getByTestId('level-requirement')).toHaveCount(0)
  await expect(row('餘燼長劍').getByTestId('level-requirement')).toHaveText('等級不足：最低 15 級')
  await expect(row('武器強化卷軸').getByTestId('scroll-info')).toHaveText('可強化武器：安全線 +6，過線失敗會毀損')
  await expect(row('熾燃武器卷軸').getByTestId('scroll-info')).toHaveText('可強化武器：安全線 +6，過線失敗會毀損；熾燃：成功時一次加 1 到 3 階')
})
