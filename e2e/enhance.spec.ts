import { expect, test, type Page } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { clickNpc, messagesOf, emptyHotbar, noGear, loadSave, selectPackItem, snapshotOf, starterSkills } from './support'

/**
 * 站在城鎮出生點的 3 級守爐衛：背包有 3 張武器強化卷軸、1 張熾燃武器卷軸、一把 +5 與一把 +6 的生鏽短劍（武器安全線 +6：
 * +5 → +6 安全，+6 → +7 成功率 45%）、一把沒強化的生鏽短劍，身上武器欄是已到上限（+10）的蛾翼短刃、身體欄是皮背心。
 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 3, highestLevel: 3, exp: 7, unspentPoints: 0, essenceUsed: 0, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: {
    gold: 12,
    pack: [
      { itemId: 'weapon-enhance-scroll', quantity: 3 },
      { itemId: 'blaze-weapon-scroll', quantity: 1 },
      { itemId: 'rusty-sword', enhancement: 5, quantity: 1 },
      { itemId: 'rusty-sword', enhancement: 6, quantity: 1 },
      { itemId: 'rusty-sword', quantity: 1 },
    ],
    equipment: { ...noGear.equipment, weapon: [{ itemId: 'veil-fang', enhancement: 10 }], body: [{ itemId: 'leather-vest', enhancement: 0 }] },
    ammo: null,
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

const floatsOf = (page: Page) => page.evaluate(() => window.__ember!.hud().floats)
const scrollCount = async (page: Page, id: string) => (await snapshotOf(page)).inventory.pack.find(entry => entry.item.id === id)?.quantity ?? 0
const swordLevels = async (page: Page) =>
  (await snapshotOf(page)).inventory.pack
    .filter(entry => entry.item.id === 'rusty-sword')
    .map(entry => entry.item.enhancement)
    .sort()

const bagOf = (page: Page) => page.getByRole('dialog', { name: '背包' })

/** 打開背包，雙擊武器強化卷軸，接著等玩家點目標。 */
async function pickUpScroll(page: Page) {
  await page.keyboard.press('Tab')
  await bagOf(page).getByRole('button', { name: '武器強化卷軸', exact: true }).dblclick()
  await expect(page.locator('body')).toHaveClass(/picking-enhance/)
}

test('使用卷軸不消耗也不跳出清單，可強化的格子依安全與否標示，滑過寫明成功率', async ({ page }) => {
  await loadSave(page, save)
  const before = await messagesOf(page)
  await pickUpScroll(page)

  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(3)
  await expect(page.locator('#overlay > .window')).toHaveCount(1)
  await expect(bagOf(page)).toContainText('武器強化卷軸 · 剩 3 張')
  await expect(bagOf(page).getByTitle('可強化武器：安全線 +6，過線失敗會毀損')).toBeVisible()
  const tile = (name: string) => bagOf(page).getByRole('button', { name, exact: true })
  await expect(tile('+5 生鏽短劍')).toHaveAttribute('data-enhance', 'safe')
  await expect(tile('+6 生鏽短劍')).toHaveAttribute('data-enhance', 'risk')
  await expect(tile('熾燃武器卷軸')).toHaveAttribute('data-enhance', 'invalid')
  const tip = page.getByRole('tooltip')
  await tile('+5 生鏽短劍').hover()
  await expect(tip).toContainText('強化到 +6　成功率 100%（安全）')
  await tile('+6 生鏽短劍').hover()
  await expect(tip).toContainText('強化到 +7　成功率 45%，失敗會毀損')
  await expect(tip).toContainText('成功時武器攻擊 8 → 12')
  expect(await messagesOf(page)).toEqual(before)
})

test('點背包短劍立刻強化一次，結果留在背包、訊息欄與角色身上，之後點裝備恢復成選取', async ({ page }) => {
  await loadSave(page, save)
  await pickUpScroll(page)

  await selectPackItem(page, '+5 生鏽短劍')
  expect(await swordLevels(page)).toEqual([0, 6, 6])
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
  await expect(page.locator('body')).not.toHaveClass(/picking-enhance/)
  await expect(bagOf(page).getByRole('status')).toHaveText('強化成功！+5 生鏽短劍 → +6')
  expect(await messagesOf(page)).toContain('強化成功！+5 生鏽短劍 → +6')
  await expect.poll(() => floatsOf(page)).toContain('強化成功 +6')

  await selectPackItem(page, '生鏽短劍')
  expect(await swordLevels(page)).toEqual([0, 6, 6])
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
})

test('雙擊目標只用一張卷軸，也不會順手穿上剛強化的短劍', async ({ page }) => {
  await loadSave(page, save)
  await pickUpScroll(page)
  await bagOf(page).getByRole('button', { name: '生鏽短劍', exact: true }).dblclick({ delay: 60 })
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
  expect(await swordLevels(page)).toEqual([1, 5, 6])
  expect((await snapshotOf(page)).inventory.equipment.weapon?.[0]?.id).toBe('veil-fang')
})

test('分類清單裡三連擊卷軸只會拿起卷軸，換到游標下的短劍不受影響', async ({ page }) => {
  await loadSave(page, { ...save, inventory: { ...save.inventory, pack: [
    { itemId: 'rusty-sword', quantity: 1 }, { itemId: 'weapon-enhance-scroll', quantity: 3 },
  ] } })
  await page.keyboard.press('Tab')
  await bagOf(page).getByRole('combobox', { name: '道具分類' }).selectOption({ label: '消耗品' })
  await bagOf(page).getByRole('button', { name: '武器強化卷軸', exact: true }).click({ clickCount: 3, delay: 40 })
  await expect(page.locator('body')).toHaveClass(/picking-enhance/)
  expect(await swordLevels(page)).toEqual([0])
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(3)
})

test('雙擊「使用」仍拿著卷軸，雙擊目標後看得到強化結果', async ({ page }) => {
  await loadSave(page, save)
  await page.keyboard.press('Tab')
  await selectPackItem(page, '武器強化卷軸')
  await bagOf(page).getByRole('button', { name: '使用武器強化卷軸' }).dblclick({ delay: 40 })
  await expect(page.locator('body')).toHaveClass(/picking-enhance/)
  await bagOf(page).getByRole('button', { name: '生鏽短劍', exact: true }).dblclick({ delay: 60 })
  await expect(bagOf(page).getByRole('status')).toHaveText('強化成功！生鏽短劍 → +1')
})

test('鍵盤按「使用」後焦點留在背包格子區，不會掉到頁面', async ({ page }) => {
  await loadSave(page, save)
  await page.keyboard.press('Tab')
  await selectPackItem(page, '武器強化卷軸')
  await bagOf(page).getByRole('button', { name: '使用武器強化卷軸' }).press('Enter')
  await expect(page.locator('body')).toHaveClass(/picking-enhance/)
  await expect(bagOf(page).locator('.fb-grid')).toBeFocused()
})

test('快捷欄防具卷軸自動開背包，點武器說明原因不消耗，點皮背心只強化背包那件', async ({ page }) => {
  const scroll = 'armor-enhance-scroll'
  await loadSave(page, {
    ...save,
    inventory: {
      ...save.inventory,
      pack: [
        { itemId: scroll, quantity: 1 },
        { itemId: 'rusty-sword', quantity: 1 },
        { itemId: 'leather-vest', quantity: 1 },
      ],
    },
    hotbar: [{ kind: 'item', itemId: scroll }, ...emptyHotbar.slice(1)],
  })

  await page.keyboard.press('Digit1')
  await expect(bagOf(page)).toBeVisible()
  await selectPackItem(page, '生鏽短劍')
  await expect(bagOf(page).getByRole('status')).toHaveClass(/loss/)
  expect(await scrollCount(page, scroll)).toBe(1)
  expect(await swordLevels(page)).toEqual([0])

  await selectPackItem(page, '皮背心')
  const { inventory } = await snapshotOf(page)
  expect(inventory.pack.find(entry => entry.item.id === 'leather-vest')?.item.enhancement).toBe(1)
  expect(inventory.equipment.body?.[0]?.enhancement).toBe(0)
  expect(await scrollCount(page, scroll)).toBe(0)
})

test('身上的裝備在裝備視窗點選，雙擊也只強化一次、不會卸下', async ({ page }) => {
  await loadSave(page, { ...save, inventory: { ...save.inventory,
    equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'rusty-sword', enhancement: 2 }] } } })
  await pickUpScroll(page)
  await page.keyboard.press('KeyE')
  const gear = page.getByRole('dialog', { name: '裝備', exact: true })
  await expect(gear.getByTestId('slot-body')).toHaveAttribute('data-enhance', 'invalid')
  await expect(gear.getByTestId('slot-weapon')).toHaveAttribute('data-enhance', 'safe')
  await gear.getByTestId('slot-weapon').dblclick({ delay: 60 })
  const { inventory } = await snapshotOf(page)
  expect(inventory.equipment.weapon?.[0]?.enhancement).toBe(3)
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
  await expect(gear.getByTestId('slot-weapon')).not.toHaveAttribute('data-enhance')
  await expect(bagOf(page).getByRole('status')).toHaveText('強化成功！+2 生鏽短劍 → +3')
})

test('Esc 與取消都只放下卷軸，背包留著，不消耗', async ({ page }) => {
  await loadSave(page, save)
  await pickUpScroll(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('body')).not.toHaveClass(/picking-enhance/)
  await expect(bagOf(page)).toBeVisible()
  await bagOf(page).getByRole('button', { name: '武器強化卷軸', exact: true }).dblclick()
  await bagOf(page).getByRole('button', { name: '取消強化選取' }).click()
  await selectPackItem(page, '+5 生鏽短劍')
  expect(await swordLevels(page)).toEqual([0, 5, 6])
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(3)
})

test('過線先彈確認，取消保留卷軸與短劍，確認後結果與快照一致', async ({ page }) => {
  await loadSave(page, save)
  await pickUpScroll(page)
  await selectPackItem(page, '+6 生鏽短劍')
  const confirm = page.getByRole('dialog', { name: '確認強化' })
  await expect(confirm).toContainText('+6 生鏽短劍 → +7：成功率 45%，失敗會毀損')
  await expect(confirm).toContainText('武器攻擊 8 → 12')
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(confirm).toHaveCount(0)
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(3)
  expect(await swordLevels(page)).toEqual([0, 5, 6])

  await bagOf(page).getByRole('button', { name: '武器強化卷軸', exact: true }).dblclick()
  await selectPackItem(page, '+6 生鏽短劍')
  await confirm.getByRole('button', { name: '確認強化' }).click()
  const status = bagOf(page).getByRole('status')
  await expect(status).toHaveText(/^強化成功！\+6 生鏽短劍 → \+7$|^強化失敗，\+6 生鏽短劍毀損了$/)
  const won = (await status.textContent())!.startsWith('強化成功')
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
  expect(await swordLevels(page)).toEqual(won ? [0, 5, 7] : [0, 5])
  await expect.poll(() => floatsOf(page)).toContain(won ? '強化成功 +7' : '毀損！')
})

test('窄版熾燃武器卷軸列出法杖成功後的魔法傷害，確認時保留毀損警告', async ({ page }) => {
  await page.setViewportSize({ width: 1152, height: 648 })
  await loadSave(page, {
    ...save,
    inventory: { ...save.inventory, pack: [{ itemId: 'blaze-weapon-scroll', quantity: 1 }, { itemId: 'ember-staff', enhancement: 8, quantity: 1 }] },
    hotbar: [{ kind: 'item', itemId: 'blaze-weapon-scroll' }, ...emptyHotbar.slice(1)],
  })
  await page.keyboard.press('Digit1')
  const power = '魔法傷害 19 → 28／43'
  await bagOf(page).getByRole('button', { name: '+8 餘燼法杖', exact: true }).hover()
  await expect(page.getByRole('tooltip')).toContainText(power)
  await selectPackItem(page, '+8 餘燼法杖')
  const confirm = page.getByRole('dialog', { name: '確認強化' })
  await expect(confirm).toContainText('+8 餘燼法杖 → +9～+10：成功率 25%，失敗會毀損')
  await expect(confirm).toContainText(power)
  await expect(confirm).toBeInViewport({ ratio: 1 })
})

/** 點商人所在的格子（NPC 站著不動，位置取自核心快照）。 */
async function openShop(page: Page) {
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await expect(shop).toBeVisible()
  return shop
}

test('賣出強化過的裝備先彈確認（取消不賣）；沒強化的按賣出就成交', async ({ page }) => {
  await loadSave(page, save)
  const shop = await openShop(page)
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  await selectPackItem(page, '+6 生鏽短劍')
  const confirm = page.getByRole('dialog', { name: '確認賣出' })
  const gold = async () => (await snapshotOf(page)).inventory.gold

  await shop.getByRole('button', { name: '賣出+6 生鏽短劍' }).click()

  await expect(confirm).toBeVisible()
  await expect(confirm).toContainText('+6 生鏽短劍 ×1 已經強化過')
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(confirm).toHaveCount(0)
  expect(await gold()).toBe(12)
  expect(await swordLevels(page)).toEqual([0, 5, 6])

  await shop.getByRole('button', { name: '賣出+6 生鏽短劍' }).click()
  await confirm.getByRole('button', { name: '確認賣出' }).click()

  await expect(confirm).toHaveCount(0)
  expect(await swordLevels(page)).toEqual([0, 5])
  expect(await gold()).toBeGreaterThan(12)
  const afterEnhanced = await gold()
  await expect.poll(async () => (await messagesOf(page)).at(-1)).toBe(`你賣掉了 +6 生鏽短劍，得到 ${afterEnhanced - 12} 金幣`)

  await selectPackItem(page, '生鏽短劍')
  await shop.getByRole('button', { name: '賣出生鏽短劍', exact: true }).click()

  await expect(confirm).toHaveCount(0)
  expect(await swordLevels(page)).toEqual([5])
  expect(await gold()).toBeGreaterThan(afterEnhanced)
})

test('丟棄強化過的裝備先彈確認：取消不丟，確認後掉在腳下仍是原來的階', async ({ page }) => {
  await loadSave(page, save)
  await page.keyboard.press('Tab')
  const inventory = page.getByRole('dialog', { name: '背包' })
  await selectPackItem(page, '+6 生鏽短劍')
  const confirm = page.getByRole('dialog', { name: '確認丟棄' })

  await inventory.getByRole('button', { name: '丟棄+6 生鏽短劍' }).click()
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(confirm).toHaveCount(0)
  expect((await snapshotOf(page)).groundItems).toEqual([])

  await inventory.getByRole('button', { name: '丟棄+6 生鏽短劍' }).click()
  await expect(confirm).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  expect((await snapshotOf(page)).groundItems).toEqual([])

  await inventory.getByRole('button', { name: '丟棄+6 生鏽短劍' }).click()
  await confirm.getByRole('button', { name: '確認丟棄' }).click()

  await expect(confirm).toHaveCount(0)
  const { groundItems } = await snapshotOf(page)
  expect(groundItems.map(item => item.loot)).toEqual([{ kind: 'item', itemId: 'rusty-sword', name: '生鏽短劍', rarity: 'common', enhancement: 6, quantity: 1 }])
  expect(await swordLevels(page)).toEqual([0, 5])
})
