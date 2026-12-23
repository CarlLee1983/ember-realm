import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test.beforeEach(async ({ page }) => {
  await loadSave(page, wardenSave({
    inventory: { ...noGear, gold: 200, pack: [{ itemId: 'ash-shell', quantity: 3 }] },
    storage: [{ itemId: 'ash-shell', quantity: 3 }, { itemId: 'rust-claw-shard', quantity: 1 }],
  }))
  await clickNpc(page, 'storekeeper')
  await expect(page.getByRole('dialog', { name: '倉庫' })).toBeVisible()
})

test('倉庫 Tab 在操作項目間移動，不會關掉背包', async ({ page }) => {
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(vault.getByRole('button', { name: '關閉' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(vault.getByRole('searchbox')).toBeFocused()
  await expect(page.getByRole('dialog', { name: '背包' })).toBeVisible()
})

test('在背包的存入資訊卡按 Tab，焦點走到存入鈕，不會關掉背包', async ({ page }) => {
  const bag = page.getByRole('dialog', { name: '背包' })
  await bag.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await bag.getByRole('spinbutton', { name: '數量' }).fill('2')
  await page.keyboard.press('Tab')
  await expect(bag.getByRole('button', { name: '增加數量' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(bag.getByRole('button', { name: '選取全部數量' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(bag.getByRole('button', { name: '存入灰燼甲殼' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: '倉庫' }).getByRole('status')).toHaveText('已存入 灰燼甲殼 ×2')
})

test('舊存檔倉庫的任務物品可取回，不能再次存入', async ({ page }) => {
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  await vault.getByRole('button', { name: '鏽爪碎片', exact: true }).click()
  await vault.getByRole('button', { name: '取出鏽爪碎片' }).click()
  await expect(vault.getByRole('status')).toContainText('已取出 鏽爪碎片 ×1')
  const shard = bag.getByRole('button', { name: '鏽爪碎片', exact: true })
  await shard.click()
  await expect(bag.getByRole('button', { name: '存入鏽爪碎片' })).toBeDisabled()
  await expect(bag.getByRole('group', { name: '道具資訊' })).toContainText('任務道具不能存入')
  await shard.dblclick()
  await expect(vault.getByRole('status')).toHaveText('任務道具不能存入')
  expect((await snapshotOf(page)).storage).toHaveLength(1)
})

test('連點取出只成交一次，之後仍可逐次點擊或用鍵盤確認，長按 Enter 只算一次', async ({ page }) => {
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const gold = page.getByRole('dialog', { name: '背包' }).getByTestId('inventory-gold')
  await vault.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  const withdraw = vault.getByRole('button', { name: '取出灰燼甲殼' })
  await withdraw.dblclick({ delay: 100 })
  await expect(gold).toHaveText('150')
  await withdraw.focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(gold).toHaveText('100')
  await withdraw.click()
  await expect(gold).toHaveText('50')
  await expect(vault.getByRole('button', { name: '灰燼甲殼', exact: true })).toHaveCount(0)
})

test('連點取出最後一件，第二下不會落到地圖把人帶走', async ({ page }) => {
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await vault.getByRole('button', { name: '鏽爪碎片', exact: true }).click()
  const before = (await snapshotOf(page)).player
  await vault.getByRole('button', { name: '取出鏽爪碎片' }).dblclick({ delay: 80 })
  await expect(vault.getByRole('status')).toContainText('已取出 鏽爪碎片 ×1')
  const card = vault.getByRole('group', { name: '道具資訊' })
  await expect(card).toBeVisible()
  await page.mouse.move(5, 5)
  await expect(card).toHaveCount(0)
  const { player } = await snapshotOf(page)
  expect([player.x, player.y]).toEqual([before.x, before.y])
  await expect(vault).toBeVisible()
})

test('鍵盤：方向鍵換格，Enter 開資訊卡，取完最後一件焦點留在倉庫', async ({ page }) => {
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const shell = vault.getByRole('button', { name: '灰燼甲殼', exact: true })
  const shard = vault.getByRole('button', { name: '鏽爪碎片', exact: true })
  await page.mouse.move(5, 5)
  await shell.focus()
  await page.keyboard.press('ArrowRight')
  await expect(shard).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(vault.getByRole('group', { name: '道具資訊' })).toBeFocused()
  await vault.getByRole('button', { name: '取出鏽爪碎片' }).press('Enter')
  await expect(shell).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('dialog', { name: '背包' })).toBeVisible()
})

test('Esc 依序收起資訊卡、背包、倉庫', async ({ page }) => {
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  await vault.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(vault.getByRole('group', { name: '道具資訊' })).toHaveCount(0)
  await expect(bag).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(bag).toHaveCount(0)
  await expect(vault).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(vault).toHaveCount(0)
})
