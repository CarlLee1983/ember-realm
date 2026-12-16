import { expect, test, type Page } from '@playwright/test'
import { emptyHotbar, loadSave, noGear, snapshotOf, wardenSave } from './support'

const hudOf = (page: Page) => page.evaluate(() => window.__ember!.hud())

/** 第一頁第 1 格放 HP 藥水、第二頁第 1 格（整個快捷欄的第 9 格）放 MP 藥水；HP 與 MP 都沒滿，各兩瓶。 */
const potionSave = () =>
  wardenSave({
    character: { ...wardenSave().character, hp: 50, mp: 5 },
    inventory: {
      gold: 0,
      pack: [
        { itemId: 'hp-potion', quantity: 2 },
        { itemId: 'mp-potion', quantity: 2 },
      ],
      ...noGear,
    },
    hotbar: emptyHotbar.map((_, slot) => (slot === 0 ? { kind: 'item', itemId: 'hp-potion' } : slot === 8 ? { kind: 'item', itemId: 'mp-potion' } : null)),
  })

const quantityOf = async (page: Page, itemId: string) => (await snapshotOf(page)).inventory.pack.find(entry => entry.item.id === itemId)?.quantity ?? 0

test.describe('快捷欄兩頁', () => {
  test('開局在第 1 頁；數字鍵對應目前頁，Tab 往後換頁、Shift+Tab 往前，頭尾相接', async ({ page }) => {
    await loadSave(page, potionSave())
    expect((await hudOf(page)).hotbar).toMatchObject({ page: 0, label: '頁 1/2（Tab 換頁）' })

    await page.keyboard.press('Digit1')
    await expect.poll(() => quantityOf(page, 'hp-potion')).toBe(1)
    expect(await quantityOf(page, 'mp-potion')).toBe(2)

    await page.keyboard.press('Tab')
    await expect.poll(async () => (await hudOf(page)).hotbar).toMatchObject({ page: 1, label: '頁 2/2（Tab 換頁）' })
    await page.keyboard.press('Digit1')
    await expect.poll(() => quantityOf(page, 'mp-potion')).toBe(1)
    expect(await quantityOf(page, 'hp-potion')).toBe(1)

    await page.keyboard.press('Tab')
    await expect.poll(async () => (await hudOf(page)).hotbar.page).toBe(0)
    await page.keyboard.press('Shift+Tab')
    await expect.poll(async () => (await hudOf(page)).hotbar.page).toBe(1)
    await page.keyboard.press('Shift+Tab')
    await expect.poll(async () => (await hudOf(page)).hotbar.page).toBe(0)
  })

  test('目前頁不存檔：換到第 2 頁後重新載入回到第 1 頁，存檔的快捷欄 16 格不變', async ({ page }) => {
    await loadSave(page, potionSave())
    await page.keyboard.press('Tab')
    await expect.poll(async () => (await hudOf(page)).hotbar.page).toBe(1)
    expect((await page.evaluate(() => window.__ember!.snapshot().hotbar)).map(slot => slot?.kind ?? null).filter(kind => kind !== null)).toEqual(['item', 'item'])

    await page.reload()
    await page.waitForFunction(() => window.__ember?.snapshot().timeMs !== undefined)

    expect((await hudOf(page)).hotbar.page).toBe(0)
    expect((await snapshotOf(page)).hotbar.map(slot => (slot?.kind === 'item' ? slot.item.id : null))).toEqual(['hp-potion', null, null, null, null, null, null, null, 'mp-potion', null, null, null, null, null, null, null])
  })

  test('技能視窗與背包的「設到快捷欄」可選兩頁共 16 格：設到第 2 頁第 2 格，訊息寫頁碼', async ({ page }) => {
    await loadSave(page, potionSave())
    await page.keyboard.press('KeyK')
    const skills = page.getByRole('dialog', { name: '技能' })
    const select = skills.getByLabel('烈焰重擊要設到的快捷欄格')
    expect(await select.locator('option').allTextContents()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '2-7', '2-8'])

    await select.selectOption({ value: '9' })
    await skills.getByRole('button', { name: '把烈焰重擊設到快捷欄' }).click()

    await expect(skills.getByRole('status')).toHaveText('已把烈焰重擊設到快捷欄第 2 頁第 2 格')
    expect((await snapshotOf(page)).hotbar[9]).toMatchObject({ kind: 'skill', skill: { id: 'flame-strike' }, formBlocked: false })
  })
})
