import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, wardenSave } from './support'

test('買賣時商品說明與交易訊息可完整閱讀', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId: 'ash-shell', quantity: 5 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  const status = shop.getByRole('status')
  const details = shop.getByRole('region', { name: '商品說明' })
  await shop.getByRole('button', { name: '選擇生鏽短劍', exact: true }).click()
  await expect(details).toBeInViewport()
  expect((await details.boundingBox())!.width).toBeGreaterThanOrEqual(400)
  async function expectReadableNotice() {
    await expect(status).toBeInViewport({ ratio: 1 })
    const box = (await status.boundingBox())!
    // 一整行容得下成交品名、數量和金額，即使仍有其他待賣道具。
    expect(box.width).toBeGreaterThanOrEqual(280)
    expect(box.height).toBeLessThan(30)
  }

  const buy = shop.getByRole('button', { name: '購買生鏽短劍' })
  const quantity = shop.getByRole('spinbutton', { name: '數量' })
  const before = await buy.boundingBox()
  await quantity.fill('10')
  await expect(status).toContainText('金幣不足')
  // Vite 載入商店與裝備預覽樣式的先後順序不應影響訊息或購買鈕。
  for (const sheet of ['forge-trade.css', 'trade-preview.css']) {
    await page.locator(`style[data-vite-dev-id$="/${sheet}"]`).evaluate(style => document.head.append(style))
    await expectReadableNotice()
    expect(await buy.boundingBox()).toEqual(before)
  }
  await quantity.fill('1')
  await buy.click()
  await expect(status).toHaveText('已購買 生鏽短劍 ×1')
  await expectReadableNotice()

  await page.keyboard.press('KeyC')
  const character = page.getByRole('dialog', { name: '角色資訊' })
  await expect(character).toBeVisible()
  await expectReadableNotice()
  const merchantBox = (await shop.boundingBox())!
  expect(merchantBox.x + merchantBox.width).toBeLessThan((await character.boundingBox())!.x)
  // 購買欄當下就要能接受輸入，也不能改變同開視窗的關閉順序。
  const arrows = shop.getByRole('button', { name: '選擇灰燼箭', exact: true })
  await arrows.click()
  await quantity.fill('5')
  await expect(shop).toContainText('合計 10 金幣')
  await page.keyboard.press('Escape')
  await expect(character).toBeHidden()
  await expect(arrows).toHaveAttribute('aria-pressed', 'true')
  await expect(quantity).toHaveValue('5')
  await expect(shop.getByTestId('shop-gold')).toHaveText('55')

  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  await shop.getByRole('button', { name: '選擇生鏽短劍', exact: true }).click()
  await shop.getByRole('button', { name: '選擇灰燼甲殼' }).dblclick()
  await expect(status).toContainText('已賣出 灰燼甲殼 ×1')
  await expectReadableNotice()
})

test('買完只剩 15 金幣，成交訊息與下次購買的差額分開顯示', async ({page}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 60, pack: [] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '選擇生鏽短劍', exact: true }).click()
  const buy = shop.getByRole('button', { name: '購買生鏽短劍' })
  const before = await buy.boundingBox()
  await buy.click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('15')
  await expect(shop.getByRole('status')).toHaveText('已購買 生鏽短劍 ×1')
  await expect(shop).toContainText('下次購買　金幣不足，還差 30')
  await expect(shop).not.toContainText('15 → -30')
  await expect(buy).toBeDisabled()
  expect(await buy.boundingBox()).toEqual(before)
  await shop.getByRole('spinbutton', { name: '數量' }).fill('2')
  await expect(shop.getByRole('status')).toHaveText('金幣不足，還差 75')
  await expect(shop).not.toContainText('下次購買')
  await expect(shop).toContainText('合計 90 金幣')
})
