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

/** 背包視窗按「使用」武器強化卷軸，打開強化視窗。 */
async function openEnhanceFromInventory(page: Page) {
  await page.keyboard.press('Tab')
  await selectPackItem(page, '武器強化卷軸')
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '使用武器強化卷軸' }).click()
  const window = page.getByRole('dialog', { name: '強化', exact: true })
  await expect(window).toBeVisible()
  return window
}

test('背包使用強化卷軸不消耗，改開強化視窗：列出身上與背包可強化的武器，到上限的灰顯寫原因，安全的標安全', async ({ page }) => {
  await loadSave(page, save)

  const before = await messagesOf(page)
  const window = await openEnhanceFromInventory(page)

  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(3)
  await expect(window).toContainText('強化：武器強化卷軸')
  await expect(window).toContainText('可強化武器：安全線 +6，過線失敗會毀損')
  await expect(window.getByTestId('enhance-scrolls')).toHaveText('3')
  const rows = window.getByTestId('enhance-target')
  await expect(rows).toHaveText([
    /\+10 蛾翼短刃.*這件裝備已經強化到上限.*身上（武器）/,
    /\+5 生鏽短劍.*→ \+6.*成功率 100%（安全）.*背包/,
    /\+6 生鏽短劍.*→ \+7.*成功率 45%.*背包/,
    /生鏽短劍.*→ \+1.*成功率 100%（安全）.*背包/,
  ])
  await expect(rows.nth(0)).toHaveClass(/disabled/)
  await expect(rows.nth(0).getByRole('button')).toBeDisabled()
  await expect(rows.nth(1)).toHaveAttribute('data-selected', 'true')
  expect(await messagesOf(page)).toEqual(before)
})

test('武器卷軸直接點背包短劍只強化一次，再點裝備不消耗卷軸', async ({ page }) => {
  await loadSave(page, save)
  await openEnhanceFromInventory(page)

  await selectPackItem(page, '生鏽短劍')
  expect(await swordLevels(page)).toEqual([1, 5, 6])
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)

  await selectPackItem(page, '+5 生鏽短劍')
  expect(await swordLevels(page)).toEqual([1, 5, 6])
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
})

test('快捷欄防具卷軸自動開背包，點武器不消耗，點皮背心只強化背包那件', async ({ page }) => {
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
  await expect(page.getByRole('dialog', { name: '背包' })).toBeVisible()
  await selectPackItem(page, '生鏽短劍')
  expect(await scrollCount(page, scroll)).toBe(1)
  expect(await swordLevels(page)).toEqual([0])

  await selectPackItem(page, '皮背心')
  const { inventory } = await snapshotOf(page)
  expect(inventory.pack.find(entry => entry.item.id === 'leather-vest')?.item.enhancement).toBe(1)
  expect(inventory.equipment.body?.[0]?.enhancement).toBe(0)
  expect(await scrollCount(page, scroll)).toBe(0)
})

test('雙擊武器卷軸再點背包過線短劍會先確認，取消保留卷軸與短劍', async ({ page }) => {
  await loadSave(page, save)
  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  await bag.getByRole('button', { name: '武器強化卷軸', exact: true }).dblclick()
  await selectPackItem(page, '+6 生鏽短劍')

  const confirm = page.getByRole('dialog', { name: '確認強化' })
  await expect(confirm).toContainText('+6 生鏽短劍 → +7：成功率 45%，失敗會毀損')
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(confirm).toHaveCount(0)
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(3)
  expect(await swordLevels(page)).toEqual([0, 5, 6])
})

test('安全線內單擊「強化」就生效：不彈確認，結果出現在視窗訊息行、訊息欄與角色身上的浮動文字，名稱顯示 +N，視窗保持開啟', async ({ page }) => {
  await loadSave(page, save)
  const window = await openEnhanceFromInventory(page)

  await window.getByRole('button', { name: '強化', exact: true }).click()

  await expect(window.getByTestId('enhance-message')).toHaveText('強化成功！+5 生鏽短劍 → +6')
  await expect(page.getByRole('dialog', { name: '確認強化' })).toHaveCount(0)
  expect(await messagesOf(page)).toContain('強化成功！+5 生鏽短劍 → +6')
  await expect.poll(() => floatsOf(page)).toContain('強化成功 +6')
  expect(await swordLevels(page)).toEqual([0, 6, 6])
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
  await expect(window.getByTestId('enhance-scrolls')).toHaveText('2')
  await expect(window).toBeVisible()
  await expect(page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '+6 生鏽短劍', exact: true })).toHaveCount(2)
  // 剛強化好的那件仍被選著，可以接著再強化（+6 → +7 過線，要彈確認）。
  await expect(window.locator('[data-testid="enhance-target"][data-selected="true"]')).toHaveText(/\+6 生鏽短劍.*→ \+7.*成功率 45%/)
})

test('過線的嘗試先彈確認，寫明成功率與失敗會毀損；取消不消耗卷軸，確認後結果出現在視窗與訊息欄', async ({ page }) => {
  await loadSave(page, save)
  const before = await messagesOf(page)
  const window = await openEnhanceFromInventory(page)
  await window.getByRole('button', { name: '選擇+6 生鏽短劍', exact: true }).click()
  await expect(window.locator('[data-testid="enhance-target"][data-selected="true"]')).toHaveText(/\+6 生鏽短劍/)
  await expect(window).toContainText('武器攻擊 8 → 12')
  const confirm = page.getByRole('dialog', { name: '確認強化' })

  await window.getByRole('button', { name: '強化', exact: true }).click()

  await expect(confirm).toBeVisible()
  await expect(confirm).toContainText('武器攻擊 8 → 12')
  await expect(confirm).toContainText('+6 生鏽短劍 → +7：成功率 45%，失敗會毀損')
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(confirm).toHaveCount(0)
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(3)
  expect(await swordLevels(page)).toEqual([0, 5, 6])
  expect(await messagesOf(page)).toEqual(before)

  await window.getByRole('button', { name: '強化', exact: true }).click()
  await confirm.getByRole('button', { name: '確認強化' }).click()

  await expect(confirm).toHaveCount(0)
  await expect(window.getByTestId('enhance-message')).toHaveText(/^強化成功！\+6 生鏽短劍 → \+7$|^強化失敗，\+6 生鏽短劍毀損了$/)
  const shown = await window.getByTestId('enhance-message').textContent()
  expect((await messagesOf(page)).at(-1)).toBe(shown)
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(2)
  // 結果與快照一致：成功就多一把 +7，毀損就少一把 +6。
  expect(await swordLevels(page)).toEqual(shown?.startsWith('強化成功') ? [0, 5, 7] : [0, 5])
  await expect.poll(() => floatsOf(page)).toContain(shown?.startsWith('強化成功') ? '強化成功 +7' : '毀損！')
})

test('窄版熾燃武器卷軸列出法杖成功後的魔法傷害，確認時保留毀損警告', async ({ page }) => {
  await page.setViewportSize({ width: 1152, height: 648 })
  await loadSave(page, {
    ...save,
    inventory: { ...save.inventory, pack: [{ itemId: 'blaze-weapon-scroll', quantity: 1 }, { itemId: 'ember-staff', enhancement: 8, quantity: 1 }] },
    hotbar: [{ kind: 'item', itemId: 'blaze-weapon-scroll' }, ...emptyHotbar.slice(1)],
  })
  await page.keyboard.press('Digit1')
  const window = page.getByRole('dialog', { name: '強化', exact: true })
  const power = '魔法傷害 19 → 28／43'
  await expect(window.getByText(power)).toBeInViewport({ ratio: 1 })
  await expect(window.getByTestId('enhance-scrolls')).toHaveText('1')
  await window.getByRole('button', { name: '強化', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: '確認強化' })
  await expect(confirm).toContainText('+8 餘燼法杖 → +9～+10：成功率 25%，失敗會毀損')
  await expect(confirm).toContainText(power)
  await expect(confirm).toBeInViewport({ ratio: 1 })
})

test('卷軸用完，強化視窗跟著關閉；快捷欄上的卷軸按數字鍵也是開視窗，不直接消耗', async ({ page }) => {
  const one = { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'weapon-enhance-scroll', quantity: 1 }, { itemId: 'rusty-sword', enhancement: 2, quantity: 1 }] }, hotbar: [{ kind: 'item', itemId: 'weapon-enhance-scroll' }, ...emptyHotbar.slice(1)] }
  await loadSave(page, one)
  const before = await messagesOf(page)
  const window = page.getByRole('dialog', { name: '強化', exact: true })

  await page.keyboard.press('Digit1')

  await expect(window).toBeVisible()
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(1)
  expect(await messagesOf(page)).toEqual(before)
  await expect(window.getByRole('button', { name: '選擇+2 生鏽短劍' })).toHaveText('已選')
  await expect(window.getByTestId('enhance-target')).toHaveText([/蛾翼短刃.*已經強化到上限/, /生鏽短劍.*→ \+3.*成功率 100%/])

  await window.getByRole('button', { name: '強化', exact: true }).click()

  await expect(window).toHaveCount(0)
  expect(await scrollCount(page, 'weapon-enhance-scroll')).toBe(0)
  expect(await swordLevels(page)).toEqual([3])
  expect((await messagesOf(page)).at(-1)).toBe('強化成功！+2 生鏽短劍 → +3')
})

/** 點商人所在的格子（NPC 站著不動，位置取自核心快照）。 */
async function openShop(page: Page) {
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await expect(shop).toBeVisible()
  return shop
}

test('賣出強化過的裝備先彈確認（取消不賣）；沒強化的照舊單擊就賣', async ({ page }) => {
  await loadSave(page, save)
  const shop = await openShop(page)
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  await shop.getByRole('button', { name: '選擇+6 生鏽短劍' }).click()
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

  await shop.getByRole('button', { name: '選擇生鏽短劍', exact: true }).click()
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
