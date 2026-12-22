import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test('整疊存取只收一次費用，第二下不處理補位道具，分頁各自記住篩選', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId:'ash-shell', quantity:5 }, { itemId:'moth-dust', quantity:2 },
    { itemId:'rust-claw-shard', quantity:1 },
  ] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault.getByRole('button', { name: '存 1 鏽爪碎片' })).toBeDisabled()
  await vault.getByRole('combobox').selectOption('可存入')
  await vault.getByRole('button', { name: '存 5 灰燼甲殼' }).dblclick({ delay: 100 })
  await expect(vault.getByRole('button', { name: '選擇飛蛾鱗粉' })).toBeFocused()
  await expect(vault.getByRole('spinbutton')).toHaveCount(0)
  expect((await snapshotOf(page)).storage.map(r => r.quantity)).toEqual([5])
  await vault.getByRole('button', { name: '存 2 飛蛾鱗粉' }).press('Enter')
  await vault.getByRole('button', { name: '取出', exact:true }).click()
  await expect(vault.getByRole('combobox')).toHaveValue('全部')
  await vault.getByRole('button', { name: '選擇灰燼甲殼' }).dblclick()
  await expect(vault.getByTestId('storage-gold')).toHaveText('100')
  await vault.getByRole('button', { name: '取 5 灰燼甲殼' }).dblclick({ delay: 100 })
  await expect(vault.getByTestId('storage-gold')).toHaveText('50')
  expect((await snapshotOf(page)).storage.map(r => r.quantity)).toEqual([2])
  await vault.getByRole('button', { name: '存入', exact:true }).click()
  await expect(vault.getByRole('combobox')).toHaveValue('可存入')
})

test('快捷存入保留追蹤材料，依強化階存入同名裝備，手續費不足不能取出', async ({ page }) => {
  await loadSave(page, wardenSave({
    resumeEffects: { trackedRecipeId: 'carapace-vest', buffs: [], cooldowns: [] },
    inventory: { ...noGear, gold: 49, pack: [
      { itemId:'ash-shell', quantity:7 },
      { itemId:'rusty-sword', enhancement:2, quantity:2 },
      { itemId:'rusty-sword', enhancement:3, quantity:1 },
    ] },
  }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await vault.getByRole('button', { name: '存 3 灰燼甲殼 配方保留 4' }).click()
  await expect(vault.getByRole('button', { name: '存 0 灰燼甲殼' })).toBeDisabled()
  await expect(vault.getByRole('button', { name: '存入灰燼甲殼' })).toBeEnabled()
  await vault.getByRole('button', { name: '選擇灰燼甲殼' }).dblclick()
  await expect(vault.getByRole('status')).toContainText('配方保留 4')
  expect((await snapshotOf(page)).storage[0].quantity).toBe(3)
  await vault.getByRole('button', { name: '選取全部數量' }).click()
  await expect(vault.getByRole('button', { name: '存 4 灰燼甲殼' })).toBeDisabled()
  await vault.getByRole('button', { name: '存入灰燼甲殼' }).click()
  await expect(vault.getByRole('status')).toContainText('已存入 灰燼甲殼 ×4')
  expect((await snapshotOf(page)).storage[0].quantity).toBe(7)
  await vault.getByRole('button', { name: '存 2 +2 生鏽短劍' }).click()
  await expect(vault.getByRole('button', { name: '存 1 +3 生鏽短劍' })).toBeEnabled()
  await expect(vault.getByTestId('storage-slots')).toHaveText('3 / 80')
  await vault.getByRole('button', { name: '取出', exact:true }).click()
  await expect(vault.getByRole('button', { name: '取 7 灰燼甲殼 手續費 50 金幣' })).toBeDisabled()
  await expect(vault.getByRole('button', { name: '取 2 +2 生鏽短劍' })).toBeDisabled()
})

test('倉庫輸入數量後同列照輸入件數交易，改選或成交才回到整疊', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 150, pack: [
    { itemId:'ash-shell', quantity:12 }, { itemId:'hp-potion', quantity:5 },
  ] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const count = vault.getByRole('spinbutton')
  await vault.getByRole('button', { name: '選擇灰燼甲殼' }).click()
  await count.fill('7')
  const partial = vault.getByRole('button', { name: '存 7 灰燼甲殼' })
  await expect(partial).toBeEnabled()
  await vault.getByRole('button', { name: '選擇HP 藥水' }).click()
  await expect(vault.getByRole('button', { name: '存 12 灰燼甲殼' })).toBeEnabled()
  await count.fill('6')
  await expect(vault.getByRole('button', { name: '存 6 HP 藥水' })).toBeDisabled()
  await vault.getByRole('button', { name: '選擇灰燼甲殼' }).click()
  await count.fill('7')
  await partial.click()
  await expect(vault.getByRole('button', { name: '存 5 灰燼甲殼' })).toBeEnabled()
  await vault.getByRole('button', { name: '取出', exact: true }).click()
  await count.fill('3')
  await vault.getByRole('button', { name: '取 3 灰燼甲殼' }).click()
  await expect(vault.getByRole('button', { name: '取 4 灰燼甲殼' })).toBeEnabled()
  await expect(vault.getByTestId('storage-gold')).toHaveText('100')
  expect((await snapshotOf(page)).storage[0].quantity).toBe(4)
})

test('倉庫快捷鈕方向鍵只選品，遇到不能存的道具停在品名', async ({ page }) => {
  await page.clock.install()
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId:'ash-shell', quantity:5 }, { itemId:'moth-dust', quantity:2 },
    { itemId:'rust-claw-shard', quantity:1 },
  ] }, storage: [
    { itemId:'hp-potion', quantity:1 }, { itemId:'ash-shell', quantity:3 }, { itemId:'moth-dust', quantity:4 },
  ] }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await vault.getByRole('button', { name: '存 5 灰燼甲殼' }).press('ArrowDown')
  await expect(vault.getByRole('button', { name: '存 2 飛蛾鱗粉' })).toBeFocused()
  await expect(vault.getByRole('button', { name: '選擇飛蛾鱗粉' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowDown')
  await expect(vault.getByRole('button', { name: '選擇鏽爪碎片' })).toBeFocused()
  await page.keyboard.press('Enter')
  expect((await snapshotOf(page)).storage.map(r => r.quantity)).toEqual([1, 3, 4])
  await vault.getByRole('button', { name: '取出', exact: true }).click()
  // 固定在這一幀，下一次方向鍵不必等到遊戲更新才能操作。
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await vault.getByRole('combobox').selectOption('雜物')
  await vault.getByRole('button', { name: '取 4 飛蛾鱗粉' }).press('ArrowUp')
  await expect(vault.getByRole('button', { name: '取 3 灰燼甲殼' })).toBeFocused()
  await page.clock.resume()
  await expect(vault.getByRole('combobox')).toHaveValue('雜物')
  expect((await snapshotOf(page)).inventory.gold).toBe(100)
  await page.keyboard.press('Enter')
  await expect(vault.getByTestId('storage-gold')).toHaveText('50')
  await expect(vault.getByRole('status')).toContainText('已取出 灰燼甲殼 ×3')
})

test('方向鍵回到仍選中的存取列，Enter 只成交手填數量', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 150, pack: [
    { itemId:'ash-shell', quantity:12 }, { itemId:'hp-potion', quantity:5 },
  ] }, storage: [{ itemId:'hp-potion', quantity:2 }] }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const count = vault.getByRole('spinbutton')
  await vault.getByRole('button', { name: '選擇灰燼甲殼' }).click()
  await count.fill('7')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(vault.getByRole('button', { name: '存 5 HP 藥水' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(count).toHaveValue('7')
  await expect(vault.getByRole('button', { name: '存 7 灰燼甲殼' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(vault.getByRole('status')).toContainText('已存入 灰燼甲殼 ×7')
  await vault.getByRole('button', { name: '取出', exact: true }).click()
  await vault.getByRole('button', { name: '選擇灰燼甲殼' }).click()
  await count.fill('3')
  await vault.getByRole('button', { name: '取 2 HP 藥水' }).press('ArrowDown')
  await expect(vault.getByRole('button', { name: '取 3 灰燼甲殼' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(vault.getByTestId('storage-gold')).toHaveText('100')
  expect((await snapshotOf(page)).storage.find(r => r.item.id === 'ash-shell')?.quantity).toBe(4)
})

test('存完最後一件、再取完最後一件，焦點回到頁籤，按 O 仍能開選項', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [{ itemId: 'ash-shell', quantity: 1 }] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const deposit = vault.getByRole('button', { name: '存入', exact: true })
  const withdraw = vault.getByRole('button', { name: '取出', exact: true })
  await vault.getByRole('button', { name: '存 1 灰燼甲殼' }).press('Enter')
  await expect(deposit).toBeFocused()
  await withdraw.click()
  await vault.getByRole('button', { name: '取 1 灰燼甲殼' }).click()
  await expect(withdraw).toBeFocused()
  expect((await snapshotOf(page)).inventory.gold).toBe(50)
  await page.keyboard.press('KeyO')
  await expect(page.getByRole('dialog', { name: '選項' })).toBeVisible()
})

test('已輸入搜尋字詞時，最後一件存完後仍可繼續編輯查詢', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [{ itemId: 'ash-shell', quantity: 1 }] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const search = vault.getByRole('searchbox', { name: '搜尋道具' })
  await search.fill('甲殼')
  await vault.getByRole('combobox', { name: '道具分類' }).selectOption('可存入')
  await vault.getByRole('button', { name: '存 1 灰燼甲殼' }).click()
  await expect(search).toBeFocused()
  await page.keyboard.press('KeyO')
  await expect(search).toHaveValue('甲殼o')
  await expect(page.getByRole('dialog', { name: '選項' })).toHaveCount(0)
  await vault.getByRole('button', { name: '關閉', exact: true }).click()
  await page.keyboard.press('KeyO')
  await expect(page.getByRole('dialog', { name: '選項' })).toBeVisible()
})
