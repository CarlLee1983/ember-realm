import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, selectPackItem, wardenSave } from './support'

test('買賣訊息完整顯示在一行，數量改變與成交都不移動購買鈕', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId: 'ash-shell', quantity: 5 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  const status = shop.getByRole('status')
  async function expectReadableNotice() {
    await expect(status).toBeInViewport({ ratio: 1 })
    const box = (await status.boundingBox())!
    // 一整行容得下成交品名、數量和金額，即使仍有其他待賣道具。
    expect(box.width).toBeGreaterThanOrEqual(280)
    expect(box.height).toBeLessThan(30)
  }

  await shop.getByRole('button', { name: '生鏽短劍', exact: true }).click()
  const buy = shop.getByRole('button', { name: '購買生鏽短劍' })
  const quantity = shop.getByRole('spinbutton', { name: '數量' })
  const before = await buy.boundingBox()
  await quantity.fill('10')
  await expect(buy).toHaveAccessibleDescription('金幣不足，還差 350')
  expect(await buy.boundingBox()).toEqual(before)
  await quantity.fill('1')
  await buy.click()
  await expect(status).toHaveText('已購買 生鏽短劍 ×1')
  await expectReadableNotice()
  expect(await buy.boundingBox()).toEqual(before)

  await page.keyboard.press('KeyC')
  const character = page.getByRole('dialog', { name: '角色資訊' })
  await expect(character).toBeVisible()
  await expectReadableNotice()
  const merchantBox = (await shop.boundingBox())!
  expect(merchantBox.x + merchantBox.width).toBeLessThan((await character.boundingBox())!.x)
  await page.keyboard.press('KeyC')

  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  await selectPackItem(page, '灰燼甲殼')
  await shop.getByRole('button', { name: '賣出灰燼甲殼' }).click()
  await expect(status).toContainText('已賣出 1 種道具')
  await expectReadableNotice()
})

test('買完只剩 15 金幣，成交訊息與下次購買的差額分開顯示', async ({page}) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 60, pack: [] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '生鏽短劍', exact: true }).click()
  const buy = shop.getByRole('button', { name: '購買生鏽短劍' })
  await buy.click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('15')
  await expect(shop.getByRole('status')).toHaveText('已購買 生鏽短劍 ×1')
  await expect(buy).toBeDisabled()
  await expect(buy).toHaveAccessibleDescription('下次購買　金幣不足，還差 30')
  await expect(shop).not.toContainText('金幣 15 →')
  await shop.getByRole('spinbutton', { name: '數量' }).fill('2')
  await expect(buy).toHaveAccessibleDescription('金幣不足，還差 75')
  await expect(shop).toContainText('合計 90 金幣')
})
