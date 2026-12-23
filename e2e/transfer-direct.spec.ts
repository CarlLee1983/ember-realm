import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test('整疊與同強化階的裝備一次取出只收一次手續費', async ({ page }) => {
  await loadSave(page, wardenSave({
    inventory: { ...noGear, gold: 100, pack: [] },
    storage: [{ itemId: 'ash-shell', quantity: 7 }, { itemId: 'rusty-sword', enhancement: 2, quantity: 2 }, { itemId: 'rusty-sword', enhancement: 3, quantity: 1 }],
  }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault.getByTestId('storage-slots')).toHaveText('4 / 80')
  for (const name of ['灰燼甲殼', '+2 生鏽短劍']) {
    await vault.getByRole('button', { name, exact: true }).click()
    await vault.getByRole('button', { name: '選取全部數量' }).click()
    await vault.getByRole('button', { name: '取出' + name }).click()
    await expect(vault.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
  const { inventory, storage } = await snapshotOf(page)
  expect(inventory.gold).toBe(0)
  expect(storage).toMatchObject([{ item: { id: 'rusty-sword', enhancement: 3 }, quantity: 1 }])
})

test('金幣、負重或格數不足時不成交，資訊卡寫出差額', async ({ page }) => {
  await loadSave(page, wardenSave({
    inventory: { ...noGear, gold: 20, pack: [{ itemId: 'iron-sword', quantity: 1 }] },
    storage: [{ itemId: 'ash-shell', quantity: 5000 }, { itemId: 'rusty-sword', quantity: 79 }],
  }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(vault.getByTestId('storage-slots')).toHaveText('80 / 80')
  await vault.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  const withdraw = vault.getByRole('button', { name: '取出灰燼甲殼' })
  await expect(withdraw).toBeDisabled()
  await expect(withdraw).toHaveAccessibleDescription('金幣不足，還差 30')
  await bag.getByRole('button', { name: '鍛鐵長劍', exact: true }).dblclick()
  await expect(vault.getByRole('status')).toHaveText('倉庫格數不足，還差 1 格')
  expect((await snapshotOf(page)).inventory.pack).toHaveLength(1)

  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 50, pack: [] }, storage: [{ itemId: 'ash-shell', quantity: 5000 }] }))
  await clickNpc(page, 'storekeeper')
  await vault.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await vault.getByRole('button', { name: '選取全部數量' }).click()
  await expect(withdraw).toHaveAccessibleDescription(/^負重超出上限 \d/)
  await expect(withdraw).toBeDisabled()
})

test('成交後數量回到 1，回血不打斷輸入中的數量', async ({ page }) => {
  const save = wardenSave()
  await loadSave(page, { ...save, character: { ...save.character, hp: 5 }, inventory: { ...noGear, gold: 150, pack: [{ itemId: 'ash-shell', quantity: 12 }] } })
  await clickNpc(page, 'storekeeper')
  const bag = page.getByRole('dialog', { name: '背包' })
  const count = bag.getByRole('spinbutton', { name: '數量' })
  await bag.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await count.fill('7')
  const hp = (await snapshotOf(page)).character!.hp
  await expect.poll(async () => (await snapshotOf(page)).character!.hp, { timeout: 30_000 }).toBeGreaterThan(hp)
  await expect(count).toBeFocused()
  await expect(count).toHaveValue('7')
  await bag.getByRole('button', { name: '存入灰燼甲殼' }).click()
  await expect(count).toHaveValue('1')
  expect((await snapshotOf(page)).storage[0].quantity).toBe(7)
})
