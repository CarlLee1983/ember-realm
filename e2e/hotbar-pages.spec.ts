import { expect, test, type Page } from '@playwright/test'
import { enterSelectedCharacter, emptyHotbar, loadSave, noGear, snapshotOf, wardenSave, selectPackItem } from './support'

const activePage = (page: Page) => page.getByRole('button', { name: /^快捷欄第[12]頁$/, pressed: true })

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
  test('開局在第 1 頁；數字鍵對應目前頁，F1、F2 直接選頁，重按同鍵留在目前頁', async ({ page }) => {
    await loadSave(page, potionSave())
    await expect(activePage(page)).toHaveText('F1頁1')

    await page.keyboard.press('Digit1')
    await expect.poll(() => quantityOf(page, 'hp-potion')).toBe(1)
    expect(await quantityOf(page, 'mp-potion')).toBe(2)

    await page.keyboard.press('F2')
    await expect(activePage(page)).toHaveText('F2頁2')
    await page.keyboard.press('Digit1')
    await expect.poll(() => quantityOf(page, 'mp-potion')).toBe(1)
    expect(await quantityOf(page, 'hp-potion')).toBe(1)

    await page.keyboard.press('F2')
    await expect(activePage(page)).toHaveText('F2頁2')
    await page.keyboard.press('F1')
    await expect(activePage(page)).toHaveText('F1頁1')
    await page.keyboard.press('F5')
    await expect.poll(() => quantityOf(page, 'hp-potion')).toBe(0)
  })

  test('目前頁不存檔：換到第 2 頁後重新載入回到第 1 頁，存檔的快捷欄 16 格不變', async ({ page }) => {
    await loadSave(page, potionSave())
    await page.keyboard.press('F2')
    await expect(activePage(page)).toHaveText('F2頁2')
    expect((await page.evaluate(() => window.__ember!.snapshot().hotbar)).map(slot => slot?.kind ?? null).filter(kind => kind !== null)).toEqual(['item', 'item'])

    await page.reload()
    await enterSelectedCharacter(page)

    await expect(activePage(page)).toHaveText('F1頁1')
    expect((await snapshotOf(page)).hotbar.map(slot => (slot?.kind === 'item' ? slot.item.id : null))).toEqual(['hp-potion', null, null, null, null, null, null, null, 'mp-potion', null, null, null, null, null, null, null])
  })

  test('技能視窗與背包的「設到快捷欄」可選兩頁共 16 格：設到第 2 頁第 2 格，訊息寫頁碼', async ({ page }) => {
    await loadSave(page, potionSave())
    await page.keyboard.press('KeyK')
    const skills = page.getByRole('dialog', { name: '技能' })
    const select = skills.getByLabel('烈焰重擊要設到的快捷欄格')
    const keys = ['F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']
    expect(await select.locator('option').allTextContents()).toEqual([
      ...keys.map(key => '1 頁 ' + key + '　' + (key === 'F5' ? 'HP 藥水' : '空')),
      ...keys.map(key => '2 頁 ' + key + '　' + (key === 'F5' ? 'MP 藥水' : '空')),
    ])
    await page.keyboard.press('Tab')
    await selectPackItem(page, 'HP 藥水')
    const bagSelect = page.getByLabel('HP 藥水要設到的快捷欄格')
    await expect(bagSelect.locator('option')).toHaveText([1, 2].flatMap(n => keys.map(key => n + ' · ' + key)))

    await select.selectOption({ value: '9' })
    await skills.getByRole('button', { name: '把烈焰重擊設到快捷欄' }).click()

    await expect(skills.getByRole('status')).toHaveText('已把烈焰重擊設到快捷欄第 2 頁第 2 格')
    expect((await snapshotOf(page)).hotbar[9]).toMatchObject({ kind: 'skill', skill: { id: 'flame-strike' }, formBlocked: false })
  })
})
