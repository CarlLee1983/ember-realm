import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test.beforeEach(async ({page}) => {
  await loadSave(page, wardenSave({
    inventory: { ...noGear, gold: 200, pack: [{ itemId:'ash-shell', quantity:3 }] },
    storage: [{ itemId:'ash-shell', quantity:3 }, { itemId:'rust-claw-shard', quantity:1 }],
  }))
  await clickNpc(page,'storekeeper')
  await expect(page.getByRole('dialog',{name:'倉庫'})).toBeVisible()
})

test('倉庫 Tab 在操作項目間移動，保留背包快捷鍵給遊戲畫面', async ({page}) => {
  const vault = page.getByRole('dialog',{name:'倉庫'})
  await expect(vault.getByRole('button',{name:'存入',exact:true})).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('dialog',{name:'背包'})).toHaveCount(0)
  await expect(vault.getByRole('button',{name:'取出',exact:true})).toBeFocused()
})

test('舊存檔倉庫的任務物品可取回，不能再次存入', async ({page}) => {
  const vault = page.getByRole('dialog',{name:'倉庫'})
  await vault.getByRole('button',{name:'取出',exact:true}).click()
  await vault.getByRole('button',{name:'選擇鏽爪碎片'}).click()
  await vault.getByRole('button',{name:'取出鏽爪碎片'}).click()
  await expect(vault.getByRole('status')).toContainText('已取出 鏽爪碎片 ×1')
  await vault.getByRole('button',{name:'存入',exact:true}).click()
  await vault.getByRole('button',{name:'選擇鏽爪碎片'}).click()
  await expect(vault.getByRole('button',{name:'存入鏽爪碎片'})).toBeDisabled()
})

test('雙擊倉庫確認鍵只成交一次，重繪後仍可逐次點擊或用鍵盤確認', async ({page}) => {
  const vault = page.getByRole('dialog',{name:'倉庫'})
  await vault.getByRole('button',{name:'取出',exact:true}).click()
  const withdraw = vault.getByRole('button',{name:'取出灰燼甲殼'})
  await withdraw.dblclick({delay:100})
  expect((await snapshotOf(page)).inventory.gold).toBe(150)
  await withdraw.press('Enter')
  await expect(vault.getByTestId('storage-gold')).toHaveText('100')
  await withdraw.click()
  await expect(vault.getByTestId('storage-gold')).toHaveText('50')
  await vault.getByRole('button',{name:'存入',exact:true}).click()
  await vault.getByRole('button',{name:'存入灰燼甲殼'}).dblclick({delay:100})
  expect((await snapshotOf(page)).storage.find(entry => entry.item.id === 'ash-shell')?.quantity).toBe(1)
})
