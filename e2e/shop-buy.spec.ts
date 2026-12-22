import { expect, test, type Page } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

async function openShop(page: Page, gold: number, change: object = {}) {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold, pack: [] }, ...change }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  const tile = (name: string) => shop.getByRole('button', { name, exact: true })
  await expect(tile('HP 藥水')).toBeVisible()
  return { shop, tile, card: shop.getByRole('group', { name: '道具資訊' }), gold: shop.getByTestId('shop-gold'), count: shop.getByRole('spinbutton', { name: '數量' }) }
}

const quantities = async (page: Page) => (await snapshotOf(page)).inventory.pack.map(({ item, quantity }) => [item.id, quantity])

test('單擊商品跳資訊卡，照輸入數量購買；換商品不移動格子', async ({ page }) => {
  const { shop, tile, card, gold, count } = await openShop(page, 400)
  await expect(card).toHaveCount(0)
  const origin = await tile('MP 藥水').boundingBox()
  await tile('HP 藥水').click()
  await expect(card).toContainText('回復 HP 50')
  await expect(gold).toHaveText('400')
  await tile('生鏽短劍').click()
  await expect(card).toContainText('武器攻擊')
  await tile('爐邊麵餅').click()
  await expect(card).toContainText('飽食度 +300')
  expect(await tile('MP 藥水').boundingBox()).toEqual(origin)
  await count.fill('5')
  await expect(card).toContainText('合計 40 金幣')
  await expect(card).toContainText('金幣 400 → 360')
  await tile('爐邊麵餅').click()
  await expect(count).toHaveValue('5')
  await shop.getByRole('button', { name: '購買爐邊麵餅' }).click()
  await expect(gold).toHaveText('360')
  await expect(card).toContainText('背包 5')
  await expect(count).toHaveValue('1')
  expect(await quantities(page)).toEqual([['hearth-cake', 5]])
})

test('雙擊商品買 1 件，連點三下也只買一次；買不起時說明原因', async ({ page }) => {
  const { shop, tile, gold } = await openShop(page, 70)
  await tile('MP 藥水').dblclick({ delay: 40 })
  await expect(gold).toHaveText('40')
  await expect(shop.getByRole('status')).toHaveText('已購買 MP 藥水 ×1')
  await tile('HP 藥水').click({ clickCount: 3, delay: 40 })
  await expect(gold).toHaveText('10')
  await tile('MP 藥水').dblclick({ delay: 40 })
  await expect(shop.getByRole('status')).toHaveText('金幣不足，還差 20')
  expect(await quantities(page)).toEqual([['mp-potion', 1], ['hp-potion', 1]])
})

test('連點購買鈕只成交一次，按住 Enter 也只算一次', async ({ page }) => {
  const { shop, tile, gold } = await openShop(page, 300)
  await tile('HP 藥水').click()
  const buy = shop.getByRole('button', { name: '購買HP 藥水' })
  await buy.click({ clickCount: 3, delay: 40 })
  await expect(gold).toHaveText('270')
  await buy.focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(gold).toHaveText('240')
  await expect(buy).toBeFocused()
})

test('方向鍵換商品，資訊卡跟著換；Enter 開卡、Esc 先收卡再關商店', async ({ page }) => {
  const { shop, tile, card, gold, count } = await openShop(page, 500)
  await tile('HP 藥水').focus()
  await page.keyboard.press('ArrowRight')
  await expect(tile('強效 HP 藥水')).toBeFocused()
  await expect(card).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(card).toBeFocused()
  await expect(card).toContainText('回復 HP 150')
  await count.fill('3')
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(tile('強效 HP 藥水')).toBeFocused()
  await tile('強效 HP 藥水').click()
  await page.keyboard.press('ArrowRight')
  await expect(tile('MP 藥水')).toBeFocused()
  await expect(card).toContainText('回復 MP 25')
  await expect(gold).toHaveText('500')
  await page.keyboard.press('Escape')
  await expect(shop).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(shop).toHaveCount(0)
  // 商店關掉後，資訊卡不能再攔走 Esc。
  await page.keyboard.press('KeyC')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: '角色資訊' })).toHaveCount(0)
})

test('資訊卡開著時直接關商店，下一個視窗按一次 Esc 就關', async ({ page }) => {
  const { shop, tile, card } = await openShop(page, 500)
  await tile('HP 藥水').click()
  await expect(card).toBeVisible()
  await shop.getByRole('button', { name: '關閉', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(shop).toHaveCount(0)
  await page.keyboard.press('KeyC')
  await expect(page.getByRole('dialog', { name: '角色資訊' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: '角色資訊' })).toHaveCount(0)
})

test('回血時資訊卡、輸入中的數量與按到一半的購買鈕都保留', async ({ page }) => {
  const save = wardenSave()
  const { shop, tile, gold, count } = await openShop(page, 500, { character: { ...save.character, hp: 5 } })
  await tile('鍛鐵長劍').click()
  await count.fill('2')
  const buy = shop.getByRole('button', { name: '購買鍛鐵長劍' })
  await buy.hover()
  await page.mouse.down()
  const hp = (await snapshotOf(page)).character!.hp
  await expect.poll(async () => (await snapshotOf(page)).character!.hp, { timeout: 30_000 }).toBeGreaterThan(hp)
  await expect(count).toHaveValue('2')
  await page.mouse.up()
  await expect(gold).toHaveText('60')
})

test('分類與搜尋縮小商品，切到賣出再回來仍保留；篩掉的商品收起資訊卡', async ({ page }) => {
  const { shop, tile, card } = await openShop(page, 500)
  const search = shop.getByRole('searchbox', { name: '搜尋商品' })
  await tile('HP 藥水').click()
  await shop.getByRole('button', { name: '武器', exact: true }).click()
  await expect(card).toHaveCount(0)
  await expect(tile('HP 藥水')).toHaveCount(0)
  await search.fill('長劍')
  await expect(shop.getByTestId('stock-item')).toHaveCount(1)
  await expect(search).toBeFocused()
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  await shop.getByRole('button', { name: '購買', exact: true }).click()
  await expect(shop.getByTestId('stock-item')).toHaveCount(1)
  await expect(search).toHaveValue('長劍')
  await search.fill('不存在')
  await expect(shop).toContainText('查無商品')
})

test('按到停用的按鈕、搜尋重排之後，焦點仍留在商店', async ({ page }) => {
  const { shop, tile, card, count } = await openShop(page, 30)
  await tile('HP 藥水').click()
  await shop.getByRole('button', { name: '購買HP 藥水' }).press('Enter')
  await expect(shop.getByTestId('shop-gold')).toHaveText('0')
  await expect(card).toBeFocused()
  await shop.getByRole('searchbox').fill('HP')
  await expect(shop.getByTestId('stock-item')).toHaveCount(2)
  await count.focus()
  await page.keyboard.press('Escape')
  await expect(tile('HP 藥水')).toBeFocused()
})

test('大額金幣成交後購買鈕不移位', async ({ page }) => {
  const { shop, tile } = await openShop(page, 1_912_345_678)
  await tile('鍛鐵長劍').click()
  const buy = shop.getByRole('button', { name: '購買鍛鐵長劍' })
  const before = await buy.boundingBox()
  await buy.click()
  await expect(shop.getByRole('status')).toHaveText('已購買 鍛鐵長劍 ×1')
  expect(await buy.boundingBox()).toEqual(before)
})

test('開著資訊卡再開角色視窗，一次 Esc 就關角色視窗', async ({ page }) => {
  const { shop, tile, card } = await openShop(page, 100)
  await tile('HP 藥水').click()
  await page.keyboard.press('KeyC')
  const character = page.getByRole('dialog', { name: '角色資訊' })
  await expect(character).toBeVisible()
  await expect(card).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(character).toHaveCount(0)
  await expect(shop).toBeVisible()
})

test('輸入法組字完成前不篩選商品', async ({ page }) => {
  const { shop } = await openShop(page, 100)
  const search = shop.getByRole('searchbox')
  const all = await shop.getByTestId('stock-item').count()
  await search.evaluate((input: HTMLInputElement) => {
    input.value = 'ㄔㄤˊ'
    input.dispatchEvent(new InputEvent('input', { isComposing: true }))
  })
  await expect(shop.getByTestId('stock-item')).toHaveCount(all)
  await search.evaluate((input: HTMLInputElement) => {
    input.value = '長劍'
    input.dispatchEvent(new CompositionEvent('compositionend'))
  })
  await expect(shop.getByTestId('stock-item')).toHaveCount(1)
})

for (const [width, height] of [[1440, 810], [960, 540], [960, 432]]) {
  test(`${width}×${height} 時資訊卡在商店外側，控制項都在卡片內、點得到`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const { shop, tile, card, gold } = await openShop(page, 500)
    await tile('鍛鐵長劍').click()
    const [left, right] = [(await shop.boundingBox())!, (await card.boundingBox())!]
    expect(left.x + left.width).toBeLessThanOrEqual(right.x)
    await expect(card).toBeInViewport({ ratio: 1 })
    for (const control of await card.locator('button, input').all()) {
      const box = (await control.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(right.x + right.width)
    }
    await shop.getByRole('button', { name: '增加數量' }).click()
    await shop.getByRole('button', { name: '購買鍛鐵長劍' }).click()
    await expect(gold).toHaveText('60')
  })
}
