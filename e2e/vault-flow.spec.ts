import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test('倉庫搜尋後可預覽全部、雙擊只存一件，成交後保留搜尋條件', async ({ page }, info) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId: 'ash-shell', quantity: 5 },
    { itemId: 'green-potion', quantity: 3 },
    { itemId: 'rusty-sword', enhancement: 2, quantity: 2 },
    { itemId: 'rusty-sword', enhancement: 3, quantity: 1 },
    { itemId: 'moth-dust', quantity: 4 },
    { itemId: 'ember-waymark', quantity: 1, remainingMs: 3600000 },
  ] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault).toBeVisible()
  for (const width of [1440,1280,960]) {
    await page.setViewportSize({ width, height: width * 9 / 16 })
    await expect.poll(() => vault.evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue('--view-height')))).toBeCloseTo(width*666/1440,0)
    const pack = vault.getByRole('group', { name: '背包' })
    const deposit = vault.getByRole('button', { name: '存入灰燼甲殼' })
    await expect(deposit).toBeInViewport({ ratio: 1 })
    const list = (await pack.boundingBox())!
    expect((await deposit.boundingBox())!.x).toBeGreaterThan(list.x + list.width)
    await page.screenshot({ path: info.outputPath('vault-'+width+'.png') })
  }
  await page.keyboard.press('KeyC')
  const character = page.getByRole('dialog', { name: '角色資訊' })
  await expect(character).toBeVisible()
  const left = (await vault.boundingBox())!
  expect(left.x + left.width).toBeLessThan((await character.boundingBox())!.x)
  await expect(vault.getByRole('button', { name: '存入灰燼甲殼' })).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('paired.png') })
  await character.getByRole('button', { name: '關閉' }).click()
  await vault.getByRole('button', { name: '選擇+2 生鏽短劍' }).click()
  await vault.getByRole('button', { name: '選取全部數量' }).click()
  await expect(vault).toContainText('格數 0 → 2')
  const search = vault.getByRole('searchbox', { name: '搜尋道具' })
  await expect(search).toHaveCount(1)
  await vault.getByRole('combobox').selectOption({ label: '可存入' })
  await expect(vault.getByRole('button', { name: '選擇引路燼符' })).toHaveCount(0)
  await search.fill('甲殼')
  await vault.getByRole('button', { name: '選取全部數量' }).click()
  await expect(vault).toContainText('背包 5 → 0')
  await expect(vault).toContainText('倉庫 0 → 5')
  await vault.getByRole('button', { name: '選擇灰燼甲殼' }).dblclick()
  await expect(vault.getByRole('status')).toContainText('已存入 灰燼甲殼 ×1')
  await expect(search).toHaveValue('甲殼')
  await expect(vault.getByRole('combobox')).toHaveValue('可存入')
  expect((await snapshotOf(page)).storage[0].quantity).toBe(1)
  await vault.getByRole('button', { name: '選取全部數量' }).click()
  await vault.getByRole('button', { name: '存入灰燼甲殼' }).click()
  await expect(vault.getByRole('status')).toContainText('已存入 灰燼甲殼 ×4')
  await expect(vault.getByRole('spinbutton')).toHaveCount(0)
  await vault.getByRole('button', { name: '取出', exact: true }).click()
  await expect(search).toHaveValue('')
  await expect(vault).toContainText('背包 0 → 1')
})

test('小視窗並排時，長品名取出收據、餘量和下次手續費差額都完整可見', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({
    inventory: { ...noGear, gold: 50, pack: [] },
    storage: [{ itemId: 'book-call-ash-thralls', quantity: 101 }],
  }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await vault.getByRole('button', { name: '取出', exact: true }).click()
  await vault.getByRole('spinbutton', { name: '數量' }).fill('100')
  await vault.getByRole('button', { name: '取出技能書：喚灰燼僕從' }).click()
  await expect(vault.getByRole('status')).toHaveText('已取出 技能書：喚灰燼僕從 ×100')
  await page.keyboard.press('KeyC')
  await expect(page.getByRole('dialog', { name: '角色資訊' })).toBeVisible()
  await expect(vault.getByRole('status')).toBeInViewport({ ratio: 1 })
  await expect(vault.getByText('背包 100', { exact: true })).toBeInViewport({ ratio: 1 })
  await expect(vault.getByText('倉庫 1', { exact: true })).toBeInViewport({ ratio: 1 })
  await expect(vault.getByTestId('storage-broke')).toBeInViewport({ ratio: 1 })
})
