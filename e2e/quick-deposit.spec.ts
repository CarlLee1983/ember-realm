import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test.use({viewport:{width:960,height:540}})

test('倉庫雙擊未選取的道具只免費存一件，單擊與鍵盤可照常選數量，雙擊不取出', async ({page}) => {
  await loadSave(page, wardenSave({inventory:{...noGear,gold:100,pack:[
    ...Array.from({length:8},(_,i) => ({itemId:'rusty-sword',enhancement:i,quantity:1})),
    {itemId:'ash-shell',quantity:5},
  ]}}))
  await clickNpc(page,'storekeeper')
  const vault = page.getByRole('dialog',{name:'倉庫'})
  const shell = vault.getByRole('button',{name:'選擇灰燼甲殼'})
  const pack = vault.getByRole('group',{name:'背包'})
  await shell.scrollIntoViewIfNeeded()
  const top = await pack.evaluate(list => list.scrollTop)
  expect(top).toBeGreaterThan(0)
  await shell.dblclick({delay:70})
  const after = await snapshotOf(page)
  expect(after.storage).toMatchObject([{item:{id:'ash-shell'},quantity:1}])
  expect(after.inventory.pack.at(-1)?.quantity).toBe(4)
  expect(after.inventory.gold).toBe(100)
  await expect(vault.getByRole('status')).toContainText('已存入 灰燼甲殼 ×1')
  await expect(shell).toBeFocused()
  expect(await pack.evaluate(list => list.scrollTop)).toBe(top)
  await expect(vault.getByText('雙擊存 1 件')).toBeVisible()
  await shell.press('Enter')
  await shell.press('Enter')
  const sword = vault.getByRole('button',{name:'選擇+7 生鏽短劍'})
  await sword.click()
  await expect(vault.getByRole('button',{name:'存入+7 生鏽短劍'})).toBeEnabled()
  expect((await snapshotOf(page)).storage).toEqual(after.storage)
  await sword.dblclick()
  await expect(vault.getByRole('status')).toContainText('已存入 +7 生鏽短劍 ×1')
  expect((await snapshotOf(page)).storage[1].item.enhancement).toBe(7)
  await shell.click()
  await vault.getByRole('spinbutton').fill('3')
  await vault.getByRole('button',{name:'存入灰燼甲殼'}).click()
  await vault.getByRole('button',{name:'取出',exact:true}).click()
  await shell.dblclick({delay:70})
  await expect(vault.getByRole('button',{name:'取出灰燼甲殼'})).toBeEnabled()
  const latest = await snapshotOf(page)
  expect(latest.inventory.gold).toBe(100)
  expect(latest.storage[0].quantity).toBe(4)
})

test('綁定、跨列點擊和已關閉的倉庫都不能快存', async ({page}) => {
  await loadSave(page, wardenSave({inventory:{...noGear,gold:100,pack:[
    {itemId:'ash-shell',quantity:2},
    {itemId:'moth-dust',quantity:3},
    {itemId:'ember-waymark',quantity:1,remainingMs:3_600_000},
  ]}}))
  await clickNpc(page,'storekeeper')
  const vault = page.getByRole('dialog',{name:'倉庫'})
  const charm = vault.getByRole('button',{name:'選擇引路燼符'})
  await charm.dblclick({delay:70})
  await expect(vault.getByRole('status')).toContainText('綁定道具不能存入')
  await expect(vault.getByRole('button',{name:'存入引路燼符'})).toBeDisabled()
  const shell = vault.getByRole('button',{name:'選擇灰燼甲殼'})
  const dust = vault.getByRole('button',{name:'選擇飛蛾鱗粉'})
  await shell.click()
  await dust.dispatchEvent('click',{detail:2})
  const old = await shell.elementHandle()
  await shell.click()
  await vault.getByRole('button',{name:'關閉'}).click()
  await old.evaluate(button => button.dispatchEvent(new MouseEvent('click',{detail:2})))
  expect((await snapshotOf(page)).storage).toEqual([])
})

test('清單底部切換到長說明時不移動點擊目標，連點四次只存一件', async ({page}) => {
  await loadSave(page, wardenSave({inventory:{...noGear,gold:100,pack:[
    ...Array.from({length:8},(_,i) => ({itemId:'rusty-sword',enhancement:i,quantity:1})),
    {itemId:'green-potion',quantity:3},
  ]}}))
  await clickNpc(page,'storekeeper')
  const potion = page.getByRole('button',{name:'選擇綠色藥水'})
  await potion.click({clickCount:4, delay:70})
  expect((await snapshotOf(page)).storage).toMatchObject([{item:{id:'green-potion'},quantity:1}])
})
