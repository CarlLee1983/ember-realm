import { expect, test, type Page } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

async function openSale(page: Page, save: object) {
  await loadSave(page, save)
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(bag).toBeVisible()
  const tile = (name: string) => bag.getByRole('button', { name, exact: true })
  return { shop, bag, tile, gold: shop.getByTestId('shop-gold') }
}

const packOf = (...pack: object[]) => wardenSave({ inventory: { ...noGear, gold: 20, pack } })

test('切到賣出就並排打開背包，單擊格子加入整疊，再點移出，按賣出所選才成交', async ({ page }) => {
  const { shop, tile, gold } = await openSale(page, packOf({ itemId: 'ash-shell', quantity: 5 }, { itemId: 'moth-dust', quantity: 4 }))
  await expect(shop.getByTestId('sale-line')).toHaveCount(0)
  await tile('灰燼甲殼').click()
  await tile('飛蛾鱗粉').click()
  await expect(tile('灰燼甲殼')).toHaveAttribute('aria-pressed', 'true')
  await expect(shop.getByTestId('sale-line')).toHaveCount(2)
  await expect(shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })).toHaveValue('5')
  await tile('飛蛾鱗粉').click()
  await expect(tile('飛蛾鱗粉')).toHaveAttribute('aria-pressed', 'false')
  await expect(shop.getByTestId('sale-line')).toHaveCount(1)
  await shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' }).fill('3')
  await expect(gold).toHaveText('20')
  await shop.getByRole('button', { name: '賣出灰燼甲殼' }).click()
  await expect(gold).toHaveText('23')
  await expect(shop.getByRole('status')).toContainText('已賣出 1 種道具，獲得 3 金幣')
  expect((await snapshotOf(page)).inventory.pack).toMatchObject([
    { item: { id: 'ash-shell' }, quantity: 2 }, { item: { id: 'moth-dust' }, quantity: 4 },
  ])
})

test('賣出頁雙擊藥水與裝備只會放進賣單，切回購買後才恢復雙擊使用', async ({ page }) => {
  const save = packOf({ itemId: 'hp-potion', quantity: 3 }, { itemId: 'rusty-sword', quantity: 1 })
  // 關閉自然回復，避免操作賣單時已回滿而無法喝藥。
  const { shop, tile, gold } = await openSale(page, { ...save, character: { ...save.character, hp: 10, satiety: 0 } })
  await tile('HP 藥水').dblclick({ delay: 60 })
  await tile('生鏽短劍').dblclick({ delay: 60 })
  await expect(shop.getByTestId('sale-line')).toHaveCount(2)
  const { inventory } = await snapshotOf(page)
  expect(inventory.equipment.weapon).toEqual([null])
  expect(inventory.pack.find(({ item }) => item.id === 'hp-potion')?.quantity).toBe(3)
  await expect(gold).toHaveText('20')
  await shop.getByRole('button', { name: '購買', exact: true }).click()
  await tile('HP 藥水').dblclick({ delay: 60 })
  await expect.poll(async () => (await snapshotOf(page)).inventory.pack.find(({ item }) => item.id === 'hp-potion')?.quantity).toBe(2)
})

test('賣出頁關掉背包後，再按一次賣出就叫回來，賣單不變；按住 Enter 只算一次', async ({ page }) => {
  const { shop, bag, tile } = await openSale(page, packOf({ itemId: 'ash-shell', quantity: 5 }))
  await tile('灰燼甲殼').focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(shop.getByTestId('sale-line')).toHaveCount(1)
  await bag.getByRole('button', { name: '關閉' }).click()
  await expect(bag).toHaveCount(0)
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  await expect(tile('灰燼甲殼')).toHaveAttribute('aria-pressed', 'true')
})

test('同名裝備一次一件，亮起的就是點過的那一格', async ({ page }) => {
  const { shop, tile } = await openSale(page, packOf(...Array.from({ length: 3 }, () => ({ itemId: 'rusty-sword', quantity: 1 }))))
  const swords = tile('生鏽短劍')
  await swords.nth(2).click()
  await expect(swords.nth(2)).toHaveAttribute('aria-pressed', 'true')
  await expect(swords.nth(0)).toHaveAttribute('aria-pressed', 'false')
  await swords.nth(0).click()
  await expect(shop.getByRole('spinbutton', { name: '生鏽短劍 數量' })).toHaveValue('2')
  await swords.nth(2).click()
  await expect(swords.nth(0)).toHaveAttribute('aria-pressed', 'true')
  await expect(swords.nth(2)).toHaveAttribute('aria-pressed', 'false')
  await shop.getByRole('button', { name: '移出生鏽短劍' }).click()
  await expect(swords.nth(0)).toHaveAttribute('aria-pressed', 'false')
})

test('任務道具與配方保留的材料點了只說明原因，全選雜物只放多餘的份數', async ({ page }) => {
  const { shop, bag, tile } = await openSale(page, {
    ...packOf({ itemId: 'ash-shell', quantity: 6 }, { itemId: 'rust-claw-shard', quantity: 1 }),
    resumeEffects: { trackedRecipeId: 'carapace-vest', buffs: [], cooldowns: [] },
  })
  await tile('鏽爪碎片').click()
  await expect(bag.getByRole('status')).toHaveText('任務道具不能賣')
  await expect(shop.getByTestId('sale-line')).toHaveCount(0)
  await shop.getByRole('button', { name: '全選可售雜物' }).click()
  await expect(shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })).toHaveValue('2')
  await shop.getByRole('button', { name: '賣出灰燼甲殼' }).click()
  await expect(bag.getByRole('button', { name: '灰燼甲殼', exact: true })).toHaveAttribute('data-sale', 'blocked')
  await tile('灰燼甲殼').click()
  await expect(bag.getByRole('status')).toContainText('製作材料已保留')
})

test('強化裝備賣出前先確認，取消後賣單還在；限時道具途中到期仍可確認', async ({ page }) => {
  const { shop, tile, gold } = await openSale(page, packOf(
    { itemId: 'rusty-sword', enhancement: 6, quantity: 1 },
    { itemId: 'ember-waymark', remainingMs: 10_000, quantity: 1 },
  ))
  await tile('+6 生鏽短劍').click()
  const sell = shop.getByRole('button', { name: '賣出+6 生鏽短劍' })
  const prompt = page.getByRole('dialog', { name: '確認賣出' })
  await sell.click()
  await expect(prompt).toContainText('+6 生鏽短劍 ×1 已經強化過')
  await prompt.getByRole('button', { name: '取消' }).click()
  await expect(sell).toBeFocused()
  await expect(gold).toHaveText('20')
  await sell.click()
  await expect.poll(async () => (await snapshotOf(page)).inventory.pack.length, { timeout: 30_000 }).toBe(1)
  await prompt.getByRole('button', { name: '確認賣出' }).click()
  await expect(gold).toHaveText('26')
})

test('無效數量不能結帳，輸入法組字完成前不採用', async ({ page }) => {
  const { shop, tile } = await openSale(page, packOf({ itemId: 'ash-shell', quantity: 104 }))
  await tile('灰燼甲殼').click()
  const count = shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })
  const sell = shop.getByRole('button', { name: '賣出灰燼甲殼' })
  for (const value of ['', '0', '-1', '1.5', '105']) {
    await count.fill(value)
    await expect(sell).toBeDisabled()
  }
  await count.fill('100')
  await expect(sell).toBeEnabled()
  await count.evaluate(input => input.dispatchEvent(new InputEvent('input', { isComposing: true })))
  await expect(sell).toBeDisabled()
  await count.dispatchEvent('compositionend')
  await sell.click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('120')
})

test('滑過格子可看單價與換裝差異，不改動賣單；材料寫明能做什麼', async ({ page }) => {
  const { shop, bag, tile } = await openSale(page, wardenSave({ inventory: {
    ...noGear, gold: 20, equipment: { ...noGear.equipment, weapon: [{ itemId: 'rusty-sword', enhancement: 0 }] },
    pack: [{ itemId: 'rusty-sword', enhancement: 6, quantity: 1 }, { itemId: 'ash-shell', quantity: 5 }],
  } }))
  await tile('+6 生鏽短劍').hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('+6')
  await expect(tip).toContainText('單價 6 金幣')
  await expect(tip).toContainText('單擊加入賣單')
  await expect(tip).not.toContainText('雙擊')
  await expect(shop.getByTestId('sale-line')).toHaveCount(0)
  await tile('灰燼甲殼').hover()
  await expect(page.getByRole('tooltip')).toContainText('製作材料 · 可製作')
})

for (const [width, height] of [[1440, 810], [960, 540], [960, 432]]) {
  test(`${width}×${height} 時賣單與背包不重疊，每一列與結帳鈕都點得到`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const { shop, bag, tile } = await openSale(page, packOf({ itemId: 'ash-shell', quantity: 5 }, { itemId: 'hp-potion', quantity: 2 }))
    await tile('灰燼甲殼').click()
    await tile('HP 藥水').click()
    const [left, right] = [(await shop.boundingBox())!, (await bag.boundingBox())!]
    expect(left.x + left.width).toBeLessThanOrEqual(right.x)
    await shop.getByRole('button', { name: '移出HP 藥水' }).click()
    const sell = shop.getByRole('button', { name: '賣出灰燼甲殼' })
    await expect(sell).toBeInViewport({ ratio: 1 })
    await sell.click()
    await expect(shop.getByTestId('shop-gold')).toHaveText('25')
  })
}
