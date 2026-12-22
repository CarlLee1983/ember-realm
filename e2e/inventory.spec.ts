import { expect, test, type Page } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { emptyHotbar, loadSave, snapshotOf, noGear, starterSkills, selectPackItem } from './support'

/** 15 級守爐衛（力 14、敏 10、體 12、智 8）：穿上生鏽短劍後攻擊 17、防禦 8（含皮背心）、命中 35。 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 15, highestLevel: 15, exp: 7, unspentPoints: 0, essenceUsed: 0, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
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

async function openBag(page: Page, state: object = save) {
  await loadSave(page, state)
  await page.keyboard.press('Tab')
  return page.getByRole('dialog', { name: '背包' })
}

test('大額金幣與負重完整顯示，和標題、關閉鈕保持間距', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  const bag = await openBag(page, { ...save, inventory: { ...save.inventory, gold: 2_000_000_000 } })
  const gold = bag.getByTestId('inventory-gold')
  const weight = bag.getByTestId('inventory-weight')
  await expect(gold).toHaveText('2,000,000,000')
  await expect(weight).toHaveText('負重 16.5 / 596　2.8%　剩餘 579.5')
  const header = bag.locator('header')
  const fields = [bag.getByRole('heading'), gold, weight, header.getByRole('button', { name: '關閉' })]
  const bounds = await header.boundingBox()
  const boxes = await Promise.all(fields.map(field => field.boundingBox()))
  for (const [index, box] of boxes.entries()) {
    if (!bounds || !box) throw new Error('缺少背包標頭欄位')
    expect(box.x).toBeGreaterThanOrEqual(bounds.x)
    expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width)
    expect(box.y).toBeGreaterThanOrEqual(bounds.y)
    expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height - 1)
    for (const other of boxes.slice(0, index)) {
      if (!other) throw new Error('缺少背包標頭欄位')
      const gapX = Math.max(box.x - other.x - other.width, other.x - box.x - box.width)
      const gapY = Math.max(box.y - other.y - other.height, other.y - box.y - box.height)
      expect(gapX >= 8 || gapY >= 2).toBe(true)
    }
  }
})

const level41 = {
  ...save,
  character: { ...save.character, classId: 'bladedancer', level: 41, highestLevel: 41,
    attributes: { str: 16, dex: 14, con: 14, int: 5, spi: 5 } },
  learnedSkills: ['swift-cut', 'whirl-slash'],
  inventory: { ...save.inventory, pack: [
    { itemId: 'galelord-mantle', quantity: 1 },
    { itemId: 'bladedancer-whirlblade', quantity: 1, enhancement: 10 },
  ] },
}

test('穿戴後從裝備視窗仍能確認最低等級、加成和強化資訊', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 432 })
  const bag = await openBag(page, level41)
  for (const name of ['風主羽氅', '+10 刃舞者的燼舞迴旋刃']) {
    await selectPackItem(page, name)
    await bag.getByRole('button', { name: '穿上' + name }).click()
  }
  await page.keyboard.press('KeyE')
  const gear = page.getByRole('dialog', { name: '裝備' })
  await gear.getByTestId('slot-cloak').click()
  await expect(gear).toContainText(/風主羽氅.*最低 41 級.*防禦 \+5/)
  await expect(gear.getByTestId('item-next-step')).toContainText('下一階 +1')
  await gear.getByTestId('slot-weapon').click()
  await expect(gear).toContainText(/刃舞者的燼舞迴旋刃.*最低 15 級.*武器攻擊 \+54/)
  await expect(gear.getByRole('button', { name: '卸下+10 刃舞者的燼舞迴旋刃' })).toBeInViewport({ ratio: 1 })
  await expect(gear.getByRole('status')).toBeInViewport({ ratio: 1 })
})

test('已達裝備等級仍顯示最低等級，強化長名稱不擠壓重量或加成', async ({ page }) => {
  const bag = await openBag(page, level41)
  for (const [width, height] of [[960, 432], [960, 540], [1440, 810]]) {
    await page.setViewportSize({ width, height })
    await expect(bag).toHaveCSS('width', width < 1280 ? '404px' : '468px')
    await selectPackItem(page, '風主羽氅')
    await expect(bag).toContainText(/史詩.*防具.*最低 41 級.*重量 2/)
    await expect(bag.getByTestId('item-bonuses')).toBeInViewport({ ratio: 1 })
    await selectPackItem(page, '+10 刃舞者的燼舞迴旋刃')
    await expect(bag).toContainText(/最低 15 級.*重量 3/)
    const name = await bag.getByText('+10 刃舞者的燼舞迴旋刃', { exact: true }).boundingBox()
    const level = await bag.getByText(/最低 15 級/).boundingBox()
    const weight = await bag.getByText('重量 3', { exact: true }).boundingBox()
    const bonus = await bag.getByTestId('item-bonuses').boundingBox()
    if (!name || !level || !weight || !bonus) throw new Error('缺少裝備資訊')
    expect(name.y + name.height).toBeLessThanOrEqual(level.y)
    expect(level.y + level.height).toBeLessThanOrEqual(weight.y)
    expect(weight.y + weight.height).toBeLessThanOrEqual(bonus.y)
    await expect(bag.getByTestId('item-bonuses')).toBeInViewport({ ratio: 1 })
    await expect(bag.getByRole('button', { name: '穿上+10 刃舞者的燼舞迴旋刃' })).toBeInViewport({ ratio: 1 })
  }
})

for (const [width, height, visible] of [[1440, 810, 49], [960, 540, 24], [960, 432, 12]]) {
  test(`${width}×${height} 背包至少看得到 ${visible} 格，資訊卡不遮格子也不推動版面`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const bag = await openBag(page)
    const grid = (await bag.locator('.fb-grid').boundingBox())!
    const shown = await bag.locator('.fb-tile').evaluateAll((tiles, bottom) =>
      tiles.filter(tile => tile.getBoundingClientRect().bottom <= bottom).length, grid.y + grid.height)
    expect(shown).toBeGreaterThanOrEqual(visible)
    const card = bag.getByRole('group', { name: '道具資訊' })
    await expect(card).toHaveCount(0)
    await selectPackItem(page, '餘燼長劍')
    await expect(card).toBeInViewport({ ratio: 1 })
    await expect(card.getByText('近戰命中 35 → 38 (+3)')).toBeInViewport({ ratio: 1 })
    await expect(card.getByRole('button', { name: '穿上餘燼長劍' })).toBeInViewport({ ratio: 1 })
    const box = (await card.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual((await bag.boundingBox())!.x)
    expect(await bag.locator('.fb-grid').boundingBox()).toEqual(grid)
  })
}

test('拖曳道具後資訊卡不會自己跳回來；按住 Enter 只喝一瓶', async ({ page }) => {
  const bag = await openBag(page, { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'hp-potion', quantity: 5 }] } })
  const card = page.getByRole('group', { name: '道具資訊' })
  const quantity = async () => (await snapshotOf(page)).inventory.pack[0].quantity
  await selectPackItem(page, 'HP 藥水')
  await card.getByRole('button', { name: '使用HP 藥水' }).focus()
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  expect(await quantity()).toBe(4)
  await bag.getByRole('button', { name: 'HP 藥水', exact: true }).dragTo(page.locator('.shortcut-grid button').first())
  await expect(card).toHaveCount(0)
  await page.keyboard.press('F5')
  await expect.poll(quantity).toBe(3)
  await expect(bag.getByRole('button', { name: 'HP 藥水', exact: true })).toHaveText('3')
  await expect(card).toHaveCount(0)
})

test('裝備資訊卡在數值變動時保留按鈕，按到一半的卸下仍有效，焦點回到裝備格', async ({ page }) => {
  await openBag(page, { ...save, hotbar: [{ kind: 'skill', skillId: 'ash-ward' }, ...emptyHotbar.slice(1)] })
  await page.keyboard.press('KeyE')
  await page.getByTestId('slot-body').click()
  const remove = page.getByRole('button', { name: '卸下皮背心' })
  await remove.hover()
  const before = (await snapshotOf(page)).character!.derived
  await page.mouse.down()
  await page.keyboard.press('F5')
  await expect.poll(async () => (await snapshotOf(page)).character!.derived).not.toEqual(before)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.mouse.up()
  await expect(page.getByTestId('slot-body')).toHaveAccessibleName(/空/)
  await expect(page.getByTestId('slot-body')).toBeFocused()
})

test('從資訊卡開重置屬性視窗，一次 Esc 就關掉它', async ({ page }) => {
  await openBag(page, { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'attribute-reset', quantity: 1 }] } })
  await page.getByRole('dialog', { name: '背包' }).getByTestId('pack-item').click()
  await page.getByRole('group', { name: '道具資訊' }).getByRole('button', { name: /^使用/ }).click()
  await expect(page.locator('.reset-window')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.reset-window')).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: '背包' })).toBeVisible()
})

test('資訊卡點別處或按 Esc 收起，背包留著；從裝備視窗點身上的裝備也用同一種卡', async ({ page }) => {
  const bag = await openBag(page)
  const card = page.getByRole('group', { name: '道具資訊' })
  await selectPackItem(page, '餘燼長劍')
  await expect(card).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(bag).toBeVisible()

  await bag.getByRole('button', { name: '生鏽短劍', exact: true }).press('Enter')
  await expect(card).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(bag.getByRole('button', { name: '生鏽短劍', exact: true })).toBeFocused()

  await selectPackItem(page, '生鏽短劍')
  await page.keyboard.press('KeyE')
  await page.getByTestId('slot-body').click()
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('皮背心')
  await card.getByRole('button', { name: '卸下皮背心' }).click()
  await expect(card).toHaveCount(0)
  await expect(page.getByTestId('slot-body')).toHaveAccessibleName(/空/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.window')).toHaveCount(1)
})

test('背包視窗列出道具、重量與金幣；穿上前顯示新舊數值比較', async ({ page }) => {
  const inventory = await openBag(page)

  await expect(page.getByTestId('inventory-gold')).toHaveText('12')
  await expect(page.getByTestId('inventory-weight')).toHaveText('負重 16.5 / 596　2.8%　剩餘 579.5')
  await expect(inventory.getByTestId('pack-item')).toHaveCount(3)
  await selectPackItem(page, '生鏽短劍')
  await expect(inventory).toContainText(/生鏽短劍.*武器.*重量 4.*近戰傷害 15 → 17 \(\+2\)/)
  await selectPackItem(page, '餘燼長劍')
  await expect(inventory).toContainText(/餘燼長劍.*武器.*重量 6.*近戰傷害 15 → 25 \(\+10\).*近戰命中 35 → 38 \(\+3\)/)
  await selectPackItem(page, '灰燼甲殼')
  await expect(inventory).toContainText(/灰燼甲殼.*雜物.*重量 1\.5.*持有 3 件/)
  await inventory.getByRole('button', { name: '開啟裝備視窗' }).click()
  await expect(page.getByTestId('slot-body')).toHaveAccessibleName(/皮背心/)
  await expect(page.getByTestId('slot-weapon')).toHaveAccessibleName(/空/)
})

test('穿上武器後數值改變、比較改以新武器為準；卸下後回到原本', async ({ page }) => {
  const inventory = await openBag(page)

  await page.keyboard.press('KeyE')
  await selectPackItem(page, '生鏽短劍')
  await inventory.getByRole('button', { name: '穿上生鏽短劍' }).click()

  expect((await snapshotOf(page)).character?.derived).toMatchObject({ meleeDamage: 17, defense: 8 })
  await expect(page.getByTestId('slot-weapon')).toHaveAccessibleName(/生鏽短劍/)
  await selectPackItem(page, '餘燼長劍')
  await expect(inventory).toContainText(/餘燼長劍.*近戰傷害 17 → 25 \(\+8\).*近戰命中 35 → 38 \(\+3\)/)
  await expect(inventory.getByRole('button', { name: '灰燼甲殼', exact: true })).toHaveText('3')
  expect(await page.evaluate(() => window.__ember!.messages().at(-1))).toBe('你穿上了生鏽短劍')

  await page.getByTestId('slot-weapon').dblclick()

  expect((await snapshotOf(page)).character?.derived).toMatchObject({ meleeDamage: 15, defense: 8 })
  await expect(page.getByTestId('slot-weapon')).toHaveAccessibleName(/空/)
  await expect(inventory.getByTestId('pack-item')).toHaveCount(3)
})

test('丟棄：道具離開背包、掉在角色腳下，重量減少', async ({ page }) => {
  const inventory = await openBag(page)

  await selectPackItem(page, '灰燼甲殼')
  await inventory.getByRole('button', { name: '丟棄灰燼甲殼' }).click()

  await page.getByRole('button', { name: '確認丟棄' }).click()
  await expect(inventory.getByRole('button', { name: '灰燼甲殼', exact: true })).toHaveText('2')
  await expect(page.getByTestId('inventory-weight')).toHaveText('負重 16 / 596　2.7%　剩餘 580')
  const { groundItems, player } = await snapshotOf(page)
  expect(groundItems.map(item => ({ x: item.x, y: item.y, loot: item.loot }))).toEqual([
    { x: player.x, y: player.y, loot: { kind: 'item', itemId: 'ash-shell', name: '灰燼甲殼', rarity: 'common', enhancement: 0, quantity: 1 } },
  ])
})

test('戒指有兩格、彈藥放專屬的彈藥欄：穿上、卸下都以整格或整疊進出', async ({ page }) => {
  const gearSave = { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'copper-ring', quantity: 1 }, { itemId: 'ash-signet', quantity: 1 }, { itemId: 'ash-arrow', quantity: 40 }] } }
  const inventory = await openBag(page, gearSave)

  await page.keyboard.press('KeyE')
  await selectPackItem(page, '銅戒指')
  await inventory.getByRole('button', { name: '穿上銅戒指' }).click()
  await selectPackItem(page, '灰燼印戒')
  await inventory.getByRole('button', { name: '穿上灰燼印戒' }).click()
  await selectPackItem(page, '灰燼箭')
  await inventory.getByRole('button', { name: '穿上灰燼箭' }).click()

  await expect(page.getByTestId('slot-ring-0')).toHaveAccessibleName(/銅戒指/)
  await expect(page.getByTestId('slot-ring-1')).toHaveAccessibleName(/灰燼印戒/)
  await expect(page.getByTestId('slot-ammo')).toHaveAccessibleName(/灰燼箭 ×40/)
  await expect(inventory.getByTestId('pack-item')).toHaveCount(0)

  await page.getByTestId('slot-ammo').dblclick()

  await expect(page.getByTestId('slot-ammo')).toHaveAccessibleName(/空/)
  await expect(inventory.getByRole('button', { name: '灰燼箭', exact: true })).toHaveText('40')
  await selectPackItem(page, '灰燼箭')
  await expect(inventory).toContainText(/灰燼箭.*彈藥/)
})

/** 站在城鎮、拿灰燼短弓（雙手武器）、彈藥欄 40 支箭的獵燼者。 */
const hunterSave = {
  ...save,
  character: { name: '阿箭', classId: 'ashhunter', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 88, mp: 44, attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  inventory: { gold: 0, pack: [{ itemId: 'wooden-buckler', quantity: 1 }], equipment: { ...noGear.equipment, weapon: [{ itemId: 'ash-bow', enhancement: 0 }], body: [{ itemId: 'leather-vest', enhancement: 0 }] }, ammo: { itemId: 'ash-arrow', quantity: 40 } },
  learnedSkills: ['precise-shot', 'cinder-arrow'],
}

test('裝備欄是人形排列：十格裝備（戒指兩格）加彈藥欄，頭在身體上、身體在腳上，武器與副手分在人形兩側，彈藥居中', async ({ page }) => {
  const inventory = await openBag(page)
  await inventory.getByRole('button', { name: '開啟裝備視窗' }).click()
  const cells = page.getByRole('dialog', { name: '裝備' }).locator('[data-testid^="slot-"]')
  const box = async (id: string) => {
    const found = await page.getByTestId(id).boundingBox()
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
  expect(weapon.x + weapon.width).toBeLessThanOrEqual(ammo.x + 1)
  expect(ammo.x + ammo.width).toBeLessThanOrEqual(offhand.x + 1)
  expect(Math.abs(weapon.y - offhand.y)).toBeLessThan(2)
  expect(necklace.x).toBeGreaterThan(body.x)
  expect(ring1.x).toBeGreaterThan(ring0.x)
  expect(ammo.y + ammo.height).toBeLessThanOrEqual(feet.y + 1)
})

test('雙手武器在手上時副手格顯示被占用，沒有卸下按鈕；換成單手武器後副手格恢復可用', async ({ page }) => {
  const inventory = await openBag(page, hunterSave)

  await page.keyboard.press('KeyE')
  await expect(page.getByTestId('slot-weapon')).toHaveAccessibleName(/灰燼短弓/)
  await expect(page.getByTestId('slot-offhand')).toHaveAccessibleName(/雙手武器占用/)
  await expect(page.getByTestId('slot-offhand')).toHaveAttribute('data-blocked', 'true')
  await page.getByTestId('slot-offhand').click()
  await expect(page.getByRole('button', { name: /^卸下/ })).toHaveCount(0)
  await expect(page.getByTestId('slot-ammo')).toHaveAccessibleName(/灰燼箭 ×40/)

  await page.getByTestId('slot-weapon').dblclick()

  await expect(page.getByTestId('slot-weapon')).toHaveAccessibleName(/空/)
  await expect(page.getByTestId('slot-offhand')).toHaveAccessibleName(/空/)
  await expect(page.getByTestId('slot-offhand')).toHaveAttribute('data-blocked', 'false')
  await selectPackItem(page, '木製圓盾')
  await inventory.getByRole('button', { name: '穿上木製圓盾' }).click()
  await expect(page.getByTestId('slot-offhand')).toHaveAccessibleName(/木製圓盾/)
})

/** 3 級守爐衛：身上武器是 +3 蛾翼短刃（最低 12 級）、身體是皮背心；背包有 +6 生鏽短劍、餘燼長劍（最低 15 級）、普通與熾燃武器卷軸。 */
const enhancedSave = {
  ...save,
  character: { ...save.character, level: 3, highestLevel: 3 },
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
  const inventory = await openBag(page, enhancedSave)
  await page.keyboard.press('KeyE')
  const gear = page.getByRole('dialog', { name: '裝備' })
  await expect(gear.getByTestId('slot-weapon')).toHaveAccessibleName(/\+3 蛾翼短刃/)
  await gear.getByTestId('slot-weapon').click()
  await expect(gear).toContainText('武器攻擊 +9、武器命中 +4')
  await expect(gear.getByTestId('item-next-step')).toHaveText('下一階 +4：安全（必成功）')
  await gear.getByTestId('slot-body').click()
  await expect(gear.getByTestId('item-next-step')).toHaveText('下一階 +1：安全（必成功）')
  await selectPackItem(page, '+6 生鏽短劍')
  await expect(inventory.getByTestId('item-bonuses')).toHaveText('武器攻擊 +8')
  await expect(inventory.getByTestId('item-next-step')).toHaveText('下一階 +7：成功率 45%')
  await expect(inventory.getByRole('button', { name: '穿上+6 生鏽短劍' })).toBeEnabled()
  await selectPackItem(page, '餘燼長劍')
  await expect(inventory).toContainText('等級不足　需要 Lv.15（目前 Lv.3）')
  await expect(inventory.getByRole('button', { name: '穿上餘燼長劍' })).toBeDisabled()
  await selectPackItem(page, '武器強化卷軸')
  await expect(inventory).toContainText('可強化武器：安全線 +6，過線失敗會毀損')
  await selectPackItem(page, '熾燃武器卷軸')
  await expect(inventory).toContainText('可強化武器：安全線 +6，過線失敗會毀損；熾燃：成功時一次加 1 到 3 階')
})
