import { expect, test } from '@playwright/test'
import { selectPackItem, clickNpc, loadSave, messagesOf, snapshotOf, walkThroughPortal, wardenSave } from './support'

const charm = (remainingMs: number) => ({ itemId: 'ember-waymark', quantity: 1, remainingMs })
/** 爐火鎮東邊大路盡頭通往灰渡的切換點；灰渡回爐火鎮的切換點在它的最西邊。 */
const eastGate = { x: 23, y: 9 }
const fordWestGate = { x: 0, y: 1 }

test('正式世界只到訪過第一個據點：傳送師的視窗與限時傳送道具開的視窗都是空狀態，後者標題顯示剩餘分鐘', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...wardenSave().inventory, pack: [charm(3_600_000)] } }))

  await clickNpc(page, 'teleporter')
  const teleporter = page.getByRole('dialog', { name: '傳送' })
  await expect(teleporter.getByRole('heading', { name: '傳送師' })).toBeVisible()
  await expect(teleporter.getByTestId('teleport-empty')).toContainText('還沒有可以傳送的據點')
  await expect(teleporter.getByTestId('teleport-option')).toHaveCount(0)

  await page.keyboard.press('Tab')
  await selectPackItem(page, '引路燼符')
  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(bag.getByTestId('item-bound')).toHaveText('綁定（不能賣、不能存、不能丟）')
  await expect(bag.getByTestId('item-remaining')).toHaveText('剩餘 60 分鐘')
  await bag.getByRole('button', { name: '使用引路燼符' }).click()

  const list = page.getByRole('dialog', { name: '傳送' })
  await expect(list).toHaveCount(1)
  await expect(list.getByRole('heading', { name: '傳送（限時傳送道具剩 60 分鐘）' })).toBeVisible()
  await expect(list.getByTestId('teleport-empty')).toBeVisible()
  expect((await snapshotOf(page)).inventory.pack.map(({ item }) => item.id)).toEqual(['ember-waymark'])
})

test('限時傳送道具到期：自動消失，訊息欄提示', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...wardenSave().inventory, pack: [charm(1500)] } }))

  await expect.poll(async () => (await messagesOf(page)).at(-1), { timeout: 15_000 }).toBe('引路燼符到期消失了')
  expect((await snapshotOf(page)).inventory.pack).toEqual([])
})

test.describe('兩個據點（E2E 情境 towns）', () => {
  test('第一次走進灰渡：訊息欄提示發現據點、到訪清單多一筆；再走一趟不重複提示', async ({ page }) => {
    await loadSave(page, wardenSave({ player: { mapId: 'town', x: 21, y: 9 } }), 'towns')

    await walkThroughPortal(page, eastGate, 'ford')

    expect((await snapshotOf(page)).settlements.map(({ id, visited, here }) => ({ id, visited, here }))).toEqual([
      { id: 'ember-hearth', visited: true, here: false },
      { id: 'cinder-ford', visited: true, here: true },
      { id: 'ember-ferry', visited: false, here: false },
      { id: 'ashen-keep', visited: false, here: false },
      { id: 'port', visited: false, here: false },
    ])
    await expect.poll(() => messagesOf(page)).toContain('發現據點：灰渡')

    await walkThroughPortal(page, fordWestGate, 'town')
    await walkThroughPortal(page, eastGate, 'ford')
    await expect.poll(async () => (await messagesOf(page)).filter(text => text === '發現據點：灰渡')).toHaveLength(1)
  })

  test('傳送師視窗：列出到訪的據點與價格，目前所在的灰顯；付費傳送到爐火鎮', async ({ page }) => {
    await loadSave(page, wardenSave({ player: { mapId: 'ford', x: 4, y: 1 }, visitedSettlements: ['ember-hearth', 'cinder-ford'], inventory: { ...wardenSave().inventory, gold: 1000 } }), 'towns')

    await clickNpc(page, 'ford-teleporter')
    const window = page.getByRole('dialog', { name: '傳送' })
    const options = window.getByTestId('teleport-option')
    await expect(options).toHaveCount(2)
    await expect(options.nth(0)).toContainText('爐火鎮')
    await expect(options.nth(0).getByTestId('teleport-price')).toHaveText('150 金幣')
    await expect(options.nth(0).getByRole('button', { name: '傳送到爐火鎮' })).toBeEnabled()
    await expect(options.nth(1)).toContainText('灰渡')
    await expect(options.nth(1).getByTestId('teleport-here')).toHaveText('目前所在')
    await expect(options.nth(1).getByRole('button', { name: '傳送到灰渡' })).toBeDisabled()

    await options.nth(0).getByRole('button', { name: '傳送到爐火鎮' }).click()

    await expect.poll(async () => (await snapshotOf(page)).mapId).toBe('town')
    const after = await snapshotOf(page)
    expect(after).toMatchObject({ player: { x: 11, y: 9 }, inventory: { gold: 850 } })
    await expect.poll(() => messagesOf(page)).toContain('你被傳送到爐火鎮，花費 150 金幣')
  })

  test('金幣不足：價格標警示、顯示還差多少、按鈕停用，金幣不變', async ({ page }) => {
    await loadSave(page, wardenSave({ player: { mapId: 'ford', x: 4, y: 1 }, visitedSettlements: ['ember-hearth', 'cinder-ford'], inventory: { ...wardenSave().inventory, gold: 100 } }), 'towns')

    await clickNpc(page, 'ford-teleporter')
    const option = page.getByRole('dialog', { name: '傳送' }).getByTestId('teleport-option').first()
    await expect(option.getByTestId('teleport-price')).toHaveClass(/warn/)
    await expect(option.getByTestId('teleport-short')).toHaveText('還差 50 金幣')
    await expect(option.getByRole('button', { name: '傳送到爐火鎮' })).toBeDisabled()
    expect((await snapshotOf(page)).inventory.gold).toBe(100)
  })

  test('限時傳送道具：同一個傳送清單免費、不必靠近傳送師，傳送後視窗關閉、道具還在', async ({ page }) => {
    await loadSave(page, wardenSave({ player: { mapId: 'ford', x: 8, y: 3 }, visitedSettlements: ['ember-hearth', 'cinder-ford'], inventory: { ...wardenSave().inventory, pack: [charm(7_200_000)] } }), 'towns')

    await page.keyboard.press('Tab')
    await selectPackItem(page, '引路燼符')
    await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '使用引路燼符' }).click()

    const window = page.getByRole('dialog', { name: '傳送' })
    await expect(window.getByRole('heading', { name: '傳送（限時傳送道具剩 120 分鐘）' })).toBeVisible()
    await expect(window.getByTestId('teleport-option').first().getByTestId('teleport-price')).toHaveText('免費')
    await window.getByRole('button', { name: '傳送到爐火鎮' }).click()

    await expect.poll(async () => (await snapshotOf(page)).mapId).toBe('town')
    await expect(window).toHaveCount(0)
    expect((await snapshotOf(page)).inventory.pack.map(({ item }) => item.id)).toEqual(['ember-waymark'])
    await expect.poll(() => messagesOf(page)).toContain('你被傳送到爐火鎮')
  })
})
