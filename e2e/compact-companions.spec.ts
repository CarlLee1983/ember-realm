import { expect, test } from '@playwright/test'
import { clickNpc, emptyHotbar, loadSave, noGear, snapshotOf, wardenSave } from './support'

test.use({ viewport: { width: 960, height: 540 } })

test.beforeEach(async ({ page }) => {
  await loadSave(page, wardenSave({
    character: {
      ...wardenSave().character, classId: 'lampbearer', level: 24, highestLevel: 24, hp: 120, mp: 150,
      attributes: { str: 7, dex: 6, con: 8, int: 9, spi: 10 },
    },
    learnedSkills: ['lamp-ward', 'lamp-mend', 'lamp-wisp'],
    companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 30 * 60_000 }],
    hotbar: [{ kind: 'skill', skillId: 'lamp-wisp' }, { kind: 'item', itemId: 'green-potion' }, ...emptyHotbar.slice(2)],
    inventory: { gold: 100, ...noGear, pack: [
      { itemId: 'green-potion', quantity: 2 },
      { itemId: 'ash-shell', quantity: 3 },
    ] },
  }))
  await page.keyboard.press('Digit1')
  await expect(page.getByTestId('companion-row')).toHaveCount(2)
  await page.keyboard.press('Digit2')
  await expect(page.getByTestId('status-chip')).toBeVisible()
})

test('同伴與增益並存時，仍可點擊地圖和圖鑑', async ({ page }) => {
  for (const name of ['世界地圖', '圖鑑']) {
    const guide = page.getByRole('button', { name, exact: true })
    await expect(guide).toBeInViewport({ ratio: 1 })
    await guide.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await expect(page.getByTestId('status-chip')).toBeInViewport({ ratio: 1 })
})

test('兩名同伴同行時仍能選取物品，存入倉庫再取出', async ({ page }) => {
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault).toBeVisible()
  await expect(page.getByTestId('companion-bar')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('status-chip')).toBeInViewport({ ratio: 1 })
  const bag = page.getByRole('dialog', { name: '背包' })
  const item = bag.getByRole('button', { name: '灰燼甲殼', exact: true })
  await expect(item).toBeInViewport({ ratio: 1 })
  await item.click()
  const deposit = bag.getByRole('button', { name: '存入灰燼甲殼' })
  await expect(deposit).toBeInViewport({ ratio: 1 })
  await deposit.click()
  await expect.poll(async () => (await snapshotOf(page)).storage).toMatchObject([{ item: { id: 'ash-shell' }, quantity: 1 }])
  await vault.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await vault.getByRole('button', { name: '取出灰燼甲殼' }).click()
  await expect.poll(async () => (await snapshotOf(page)).storage).toEqual([])
  const { inventory } = await snapshotOf(page)
  expect(inventory.pack.find(entry => entry.item.id === 'ash-shell')?.quantity).toBe(3)
  expect(inventory.gold).toBe(50)
})
