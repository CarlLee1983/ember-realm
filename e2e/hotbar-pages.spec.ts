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

  test('技能資訊卡與背包的快捷欄選擇都有兩頁共 16 格：放到第 2 頁 F6，再取代已有的道具', async ({ page }) => {
    await loadSave(page, potionSave())
    await page.keyboard.press('KeyK')
    const skills = page.getByRole('dialog', { name: '技能' })
    const keys = ['F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']
    await skills.getByRole('button', { name: '烈焰重擊', exact: true }).click()
    const slots = skills.getByRole('group', { name: '放到快捷欄' }).getByRole('button')
    await expect(slots).toHaveText([...keys, ...keys])
    await expect(slots.nth(0)).toHaveAccessibleName('把烈焰重擊放到第 1 頁 F5，目前HP 藥水')
    await expect(slots.nth(8)).toHaveAccessibleName('把烈焰重擊放到第 2 頁 F5，目前MP 藥水')
    await slots.nth(9).click()
    await expect(skills.getByRole('status')).toHaveText('已放到第 2 頁 F6')
    expect((await snapshotOf(page)).hotbar[9]).toMatchObject({ kind: 'skill', skill: { id: 'flame-strike' }, formBlocked: false })
    await slots.nth(8).click()
    await expect(skills.getByRole('status')).toHaveText('已放到第 2 頁 F5，取代MP 藥水')

    await page.keyboard.press('Tab')
    await selectPackItem(page, 'HP 藥水')
    const bagSelect = page.getByLabel('HP 藥水要設到的快捷欄格')
    await expect(bagSelect.locator('option')).toHaveText([1, 2].flatMap(n => keys.map(key => n + ' · ' + key)))
  })
})
