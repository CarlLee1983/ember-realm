import { expect, test, type Page } from '@playwright/test'
import { clickNpc, createCharacter, enterSelectedCharacter, openGame, selectPackItem, snapshotOf } from './support'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function sellAndDepositRest(page: Page, name: string, sold: number) {
  await clickNpc(page, 'merchant')
  await button(page, '賣出').click()
  await selectPackItem(page, name)
  await page.getByRole('spinbutton', { name: name + ' 數量', exact: true }).fill(String(sold))
  await button(page, '賣出' + name).click()
  expect((await snapshotOf(page)).inventory.gold).toBe(120)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await clickNpc(page, 'storekeeper')
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name, exact: true }).dblclick()
  await expect(page.getByRole('dialog', { name: '倉庫' }).getByRole('status')).toContainText('已存入 ' + name)
}

async function withdrawStack(page: Page, name: string) {
  const item = page.getByRole('dialog', { name: '倉庫' }).getByRole('button', { name, exact: true })
  await item.click()
  await button(page, '選取全部數量').click()
  await button(page, '取出' + name).click()
  await expect(item).toHaveCount(0)
  expect((await snapshotOf(page)).inventory.gold).toBe(70)
}

async function expectSupplies(page: Page, name: string, arrows: number, potions: number) {
  const { character, inventory } = await snapshotOf(page)
  expect(character?.name).toBe(name)
  expect(inventory.ammo).toBeNull()
  const count = (id: string) => inventory.pack.reduce((n, row) => n + (row.item.id === id ? row.quantity : 0), 0)
  expect(count('ash-arrow')).toBe(arrows)
  expect(count('mp-potion')).toBe(potions)
}

test('新獵燼者和焰語者可賣出起手補給，付費互領剩下的整疊，重開後不能再領', async ({ page }) => {
  test.setTimeout(120_000)
  await openGame(page)
  await createCharacter(page, '阿弓', 'ashhunter')
  await page.keyboard.press('KeyE')
  await expect(page.getByTestId('slot-ammo')).toHaveAccessibleName(/灰燼箭 ×500/)
  await page.getByTestId('slot-ammo').dblclick()
  await page.keyboard.press('KeyE')
  await expectSupplies(page, '阿弓', 500, 1)
  await sellAndDepositRest(page, '灰燼箭', 120)
  await expectSupplies(page, '阿弓', 0, 1)

  await page.keyboard.press('KeyO')
  await button(page, '儲存並返回選角').click()
  await button(page, '建立角色').click()
  await createCharacter(page, '阿焰', 'flamespeaker')
  await expectSupplies(page, '阿焰', 0, 40)
  await sellAndDepositRest(page, 'MP 藥水', 8)
  await withdrawStack(page, '灰燼箭')
  await expectSupplies(page, '阿焰', 380, 0)

  await page.reload()
  await button(page, '選擇 阿弓').click()
  await enterSelectedCharacter(page)
  await clickNpc(page, 'storekeeper')
  await withdrawStack(page, 'MP 藥水')

  for (const [name, arrows, potions] of [['阿弓', 0, 33], ['阿焰', 380, 0]] as const) {
    await page.reload()
    await button(page, '選擇 ' + name).click()
    await enterSelectedCharacter(page)
    await expectSupplies(page, name, arrows, potions)
    expect(await snapshotOf(page)).toMatchObject({ inventory: { gold: 70 }, storage: [] })
  }
})
