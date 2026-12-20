import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test('快賣按鈕連點只賣一件，售罄後不誤賣下一列，保留賣單與焦點', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'hp-potion', quantity: 1 },
    { itemId: 'ash-shell', quantity: 5 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const count = shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })
  await count.fill('3')
  const potion = shop.getByRole('button', { name: '快賣一件 HP 藥水' })
  const shell = shop.getByRole('button', { name: '快賣一件 灰燼甲殼' })
  await expect(potion).toBeVisible()
  await potion.dblclick({ delay: 100 })
  await expect(shell).toBeFocused()
  await expect(count).toHaveValue('3')
  await expect(shop.getByTestId('shop-gold')).toHaveText('35')
  await page.keyboard.press('Enter')
  await expect(count).toHaveValue('2')
  expect((await snapshotOf(page)).inventory).toMatchObject({ gold: 36, pack: [
    { item: { id: 'ash-shell' }, quantity: 4 },
  ] })
})

test('快賣保留追蹤材料及任務道具，強化品要確認，取消後可繼續操作', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({
    resumeEffects: { trackedRecipeId: 'carapace-vest', buffs: [], cooldowns: [] },
    inventory: { ...noGear, gold: 20, pack: [
      { itemId: 'rusty-sword', enhancement: 6, quantity: 1 },
      { itemId: 'ash-shell', quantity: 5 },
      { itemId: 'rust-claw-shard', quantity: 1 },
    ] },
  }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const shell = shop.getByRole('button', { name: '快賣一件 灰燼甲殼' })
  const sword = shop.getByRole('button', { name: '快賣一件 +6 生鏽短劍' })
  await expect(shop.getByRole('button', { name: '快賣一件 鏽爪碎片' })).toBeDisabled()
  await shell.click()
  await expect(shell).toBeDisabled()
  await sword.click()
  const prompt = page.getByRole('dialog', { name: '確認賣出' })
  await expect(prompt).toContainText('+6 生鏽短劍 ×1')
  await prompt.getByRole('button', { name: '取消' }).click()
  await expect(sword).toBeFocused()
  await expect(shop.getByTestId('shop-gold')).toHaveText('21')
  await sword.press('Enter')
  await prompt.getByRole('button', { name: '確認賣出' }).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('27')
})

test('售罄重繪後，同一位置緊接的獨立點擊不會賣掉補位道具', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'hp-potion', quantity: 1 },
    { itemId: 'ash-shell', quantity: 6 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const potion = shop.getByRole('button', { name: '快賣一件 HP 藥水' })
  const box = await potion.boundingBox()
  if (!box) throw new Error('找不到藥水快賣鈕')
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.click(x, y)
  await potion.waitFor({ state: 'detached' })
  await page.mouse.click(x, y)
  expect((await snapshotOf(page)).inventory).toMatchObject({ gold: 35, pack: [
    { item: { id: 'ash-shell' }, quantity: 6 },
  ] })
})

test('快賣方向鍵跳過禁售列與篩掉的列，只在按下 Enter 時成交', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'ash-shell', quantity: 2 },
    { itemId: 'rust-claw-shard', quantity: 1 },
    { itemId: 'hp-potion', quantity: 1 },
    { itemId: 'moth-dust', quantity: 2 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const shell = shop.getByRole('button', { name: '快賣一件 灰燼甲殼' })
  const dust = shop.getByRole('button', { name: '快賣一件 飛蛾鱗粉' })
  await shell.press('ArrowDown')
  await expect(shop.getByRole('button', { name: '快賣一件 HP 藥水' })).toBeFocused()
  await shop.getByRole('combobox', { name: '賣出分類' }).selectOption({ label: '雜物' })
  await dust.press('ArrowUp')
  await expect(shell).toBeFocused()
  await expect(shop.getByTestId('shop-gold')).toHaveText('20')
  await page.keyboard.press('Enter')
  await expect(shop.getByTestId('shop-gold')).toHaveText('21')
})

test('直接快賣最後一件，焦點回到賣出頁籤，按 O 不會輸入搜尋字', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [{ itemId: 'ash-shell', quantity: 1 }] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  const sell = shop.getByRole('button', { name: '賣出', exact: true })
  await sell.click()
  await shop.getByRole('button', { name: '快賣一件 灰燼甲殼' }).press('Enter')
  await expect(sell).toBeFocused()
  expect((await snapshotOf(page)).inventory.pack).toHaveLength(0)
  await page.keyboard.press('KeyO')
  await expect(page.getByRole('dialog', { name: '選項' })).toBeVisible()
})

test('快賣最後一個搜尋結果後，仍能在原本搜尋字詞後接著打字', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'ash-shell', quantity: 1 },
    { itemId: 'hp-potion', quantity: 1 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const search = shop.getByRole('searchbox', { name: '搜尋背包' })
  await search.fill('甲殼')
  await shop.getByRole('button', { name: '快賣一件 灰燼甲殼' }).click()
  await expect(search).toBeFocused()
  await page.keyboard.press('KeyO')
  await expect(search).toHaveValue('甲殼o')
  await expect(page.getByRole('dialog', { name: '選項' })).toHaveCount(0)
  expect((await snapshotOf(page)).inventory.pack).toMatchObject([{ item: { id: 'hp-potion' }, quantity: 1 }])
  await shop.getByRole('button', { name: '關閉', exact: true }).click()
  await page.keyboard.press('KeyO')
  await expect(page.getByRole('dialog', { name: '選項' })).toBeVisible()
})
