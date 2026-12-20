import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, wardenSave } from './support'

test('賣出前依強化階比較同名武器，滑過或聚焦都不改動賣單', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 })
  await loadSave(page, wardenSave({ inventory: {
    ...noGear, gold: 20,
    equipment: { ...noGear.equipment, weapon: [{ itemId: 'rusty-sword', enhancement: 0 }] },
    pack: [
      { itemId: 'rusty-sword', enhancement: 6, quantity: 1 },
      { itemId: 'rusty-sword', quantity: 1 },
      { itemId: 'ash-shell', quantity: 5 },
    ],
  } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const enhanced = shop.getByRole('button', { name: '選擇+6 生鏽短劍' })
  const plain = shop.getByRole('button', { name: '選擇生鏽短劍' })
  const preview = shop.getByRole('region', { name: '賣出道具說明' })
  await expect(enhanced).toBeVisible()
  await expect(preview).toContainText('+6 生鏽短劍')
  await expect(preview.getByTestId('shop-bonuses')).toHaveText('武器攻擊 +8')
  await expect(preview.getByTestId('shop-current')).toContainText('生鏽短劍')
  await expect(preview.getByTestId('shop-specs')).toContainText('射程')
  await expect(preview.getByTestId('shop-changes')).toContainText('(+6)')

  await shop.getByRole('button', { name: '選擇灰燼甲殼' }).click()
  const count = shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })
  await count.fill('3')
  await plain.hover()
  await expect(preview.getByTestId('shop-bonuses')).toHaveText('武器攻擊 +2')
  await expect(preview.getByTestId('shop-changes')).toHaveText('換裝後能力不變')
  await enhanced.focus()
  await expect(preview.getByTestId('shop-changes')).toContainText('(+6)')
  await expect(enhanced).toHaveAttribute('aria-pressed', 'false')
  await expect(plain).toHaveAttribute('aria-pressed', 'false')
  await expect(count).toHaveValue('3')
  await page.keyboard.press('Enter')
  await expect(enhanced).toHaveAttribute('aria-pressed', 'true')
  await expect(count).toHaveValue('3')
  await expect(shop.getByTestId('shop-gold')).toHaveText('20')
})

test('窄視窗可檢視用途與單價，篩選或售罄不殘留舊說明', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 432 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'hp-potion', quantity: 1 },
    { itemId: 'ash-shell', quantity: 5 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const preview = shop.getByRole('region', { name: '賣出道具說明' })
  const shell = shop.getByRole('button', { name: '選擇灰燼甲殼' })
  const potion = shop.getByRole('button', { name: '選擇HP 藥水' })
  const submit = shop.getByRole('button', { name: '賣出灰燼甲殼' })
  await shell.click()
  const count = shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })
  await count.fill('3')
  await potion.hover()
  await expect(preview).toContainText('回復 HP 50')
  await expect(preview).toContainText('單價 15 金幣')
  await expect(count).toBeInViewport({ ratio: 1 })
  const search = shop.getByRole('searchbox', { name: '搜尋背包' })
  await search.fill('灰燼')
  await expect(preview).toContainText('製作材料')
  await expect(preview).toContainText('單價 1 金幣')
  await expect(preview).not.toContainText('回復 HP')
  for (const control of [preview, count, submit]) {
    await expect(control).toBeInViewport({ ratio: 1 })
    await control.click({ trial: true })
  }
  await search.fill('不存在')
  await expect(preview).toHaveText('沒有符合的道具')
  await search.clear()
  await potion.dblclick()
  await expect(shop.getByTestId('shop-gold')).toHaveText('35')
  await expect(preview).toContainText('灰燼甲殼')
  await expect(count).toHaveValue('3')
  await shell.dblclick()
  await expect(shop.getByTestId('shop-gold')).toHaveText('36')
  await expect(count).toHaveValue('2')
  await count.fill('4')
  await submit.click()
  await expect(preview).toHaveText('背包是空的')
})

test('預覽依角色標示使用限制，快賣售罄後鍵盤能從下一件接續操作', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 432 })
  await loadSave(page, wardenSave({
    character: { ...wardenSave().character, level: 30, highestLevel: 30, essenceUsed: 5 },
    inventory: { ...noGear, gold: 20, pack: [
      { itemId: 'transform-scroll-4', quantity: 1 },
      { itemId: 'ember-essence', quantity: 1 },
    ] },
  }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const preview = shop.getByRole('region', { name: '賣出道具說明' })
  const scroll = shop.getByRole('button', { name: '選擇四階變身卷軸' })
  const essence = shop.getByRole('button', { name: '選擇餘燼精華' })
  await expect(preview).toContainText('四階變身卷軸')
  await expect(preview).toContainText('目前最高 3 階')
  await expect(preview).toContainText('4 階需 41 級')
  await scroll.focus()
  await scroll.dblclick()
  await expect(preview).toContainText('餘燼精華')
  await expect(preview).toContainText('已經用到上限')
  await expect(essence).toBeFocused()
  await expect(essence).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Tab')
  await expect(shop.getByRole('button', { name: '增加數量' })).toBeFocused()
  await essence.dblclick()
  await expect(preview).toHaveText('背包是空的')
  await expect(shop.getByRole('button', { name: '賣出', exact: true })).toBeFocused()
})
