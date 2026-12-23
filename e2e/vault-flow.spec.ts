import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

for (const [width, height] of [[1440, 810], [960, 540]] as const) {
  test(`${width}×${height} 倉庫與背包並排，兩邊的資訊卡都完整可按、不蓋住自己的格子`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await loadSave(page, wardenSave({
      inventory: { ...noGear, gold: 100, pack: [{ itemId: 'ash-shell', quantity: 5 }] },
      storage: [{ itemId: 'hp-potion', quantity: 9 }],
    }))
    await clickNpc(page, 'storekeeper')
    const vault = page.getByRole('dialog', { name: '倉庫' })
    const bag = page.getByRole('dialog', { name: '背包' })
    await expect(vault).toBeVisible()
    await expect(bag).toBeVisible()
    const [left, right] = [(await vault.boundingBox())!, (await bag.boundingBox())!]
    expect(left.x + left.width).toBeLessThanOrEqual(right.x)

    await vault.getByRole('button', { name: 'HP 藥水', exact: true }).click()
    const out = vault.getByRole('group', { name: '道具資訊' })
    await expect(out).toBeInViewport({ ratio: 1 })
    await expect(out).toContainText('手續費 50 金幣')
    expect((await out.boundingBox())!.x).toBeGreaterThanOrEqual(left.x + left.width)

    // 小畫面的資訊卡會暫時蓋住背包一部分，先用 Esc 收起。
    await page.keyboard.press('Escape')
    await expect(out).toHaveCount(0)
    await bag.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
    const into = bag.getByRole('group', { name: '道具資訊' })
    await expect(into).toBeInViewport({ ratio: 1 })
    await expect(into).toContainText('免費')
    const box = (await into.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(right.x)
    await expect(bag.getByRole('button', { name: '存入灰燼甲殼' })).toBeInViewport({ ratio: 1 })
  })
}

test('在資訊卡選數量存入與取出，搜尋與分類留在原處', async ({ page }) => {
  await loadSave(page, wardenSave({
    inventory: { ...noGear, gold: 100, pack: [{ itemId: 'ash-shell', quantity: 5 }] },
    storage: [{ itemId: 'hp-potion', quantity: 2 }, { itemId: 'rusty-sword', enhancement: 2, quantity: 1 }],
  }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  await bag.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await bag.getByRole('spinbutton', { name: '數量' }).fill('4')
  await expect(bag.getByRole('group', { name: '道具資訊' })).toContainText(/背包 5 → 1.*倉庫 0 → 4/)
  await bag.getByRole('button', { name: '存入灰燼甲殼' }).click()
  await expect(vault.getByRole('status')).toHaveText('已存入 灰燼甲殼 ×4')
  await expect(vault.getByTestId('storage-slots')).toHaveText('3 / 80')

  const search = vault.getByRole('searchbox', { name: '搜尋道具' })
  await search.fill('甲殼')
  await expect(vault.getByTestId('vault-item')).toHaveCount(1)
  await vault.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await vault.getByRole('button', { name: '增加數量' }).click()
  await vault.getByRole('button', { name: '取出灰燼甲殼' }).click()
  await expect(vault.getByRole('status')).toHaveText('已取出 灰燼甲殼 ×2，手續費 50 金幣')
  await expect(bag.getByTestId('inventory-gold')).toHaveText('50')
  await expect(search).toHaveValue('甲殼')
  expect((await snapshotOf(page)).storage.find(({ item }) => item.id === 'ash-shell')?.quantity).toBe(2)

  await search.fill('+2')
  await expect(vault.getByTestId('vault-item')).toHaveAccessibleName('+2 生鏽短劍')
  await search.fill('')
  await vault.getByRole('combobox', { name: '倉庫道具分類' }).selectOption({ label: '消耗品' })
  await expect(vault.getByTestId('vault-item')).toHaveAccessibleName('HP 藥水')
  await search.fill('不存在')
  await expect(vault).toContainText('沒有符合的道具')
})

test('離開倉庫後，背包的雙擊與資訊卡回到平常的用法', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 0, pack: [{ itemId: 'rusty-sword', quantity: 1 }] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  const sword = bag.getByRole('button', { name: '生鏽短劍', exact: true })
  await sword.click()
  await expect(bag.getByRole('button', { name: '存入生鏽短劍' })).toBeVisible()
  await vault.getByRole('button', { name: '關閉' }).click()
  await expect(vault).toHaveCount(0)
  await expect(bag.getByRole('button', { name: /存入/ })).toHaveCount(0)
  await sword.dblclick()
  await expect.poll(async () => (await snapshotOf(page)).inventory.equipment.weapon[0]?.id).toBe('rusty-sword')
  expect((await snapshotOf(page)).storage).toEqual([])
})
