import { expect, test, type Page } from '@playwright/test'
import { zoneFixture } from '../src/core/balance-fixture'
import { selectPackItem, clickNpc, clickTile, loadSave, messagesOf, snapshotOf, wardenSave, fieldEntrance } from './support'

/** 守爐衛 3 級：「清掃甲蟲」（1 級，擊殺 2 隻灰燼甲蟲）與「收集鱗粉」（3 級，收集 2 個飛蛾鱗粉）都能接。 */
const level3 = { ...wardenSave().character, level: 3, highestLevel: 3 }
const open = (page: Page, overrides: Readonly<Record<string, unknown>> = {}) => loadSave(page, wardenSave({ character: level3, ...overrides }), 'towns')

const questWindow = (page: Page) => page.getByRole('dialog', { name: '任務' })
const entryOf = (page: Page, questId: string) => questWindow(page).locator(`[data-quest-id="${questId}"]`)

test('等級不足的任務看得到需要等級但沒有接取鈕；達到等級的可以接取', async ({ page }) => {
  await loadSave(page, wardenSave(), 'towns')

  await clickNpc(page, 'elder')

  await expect(questWindow(page).getByTestId('quest-entry')).toHaveCount(2)
  await expect(entryOf(page, 'beetle-sweep').getByTestId('quest-objective')).toHaveText('擊殺 灰燼甲蟲　0／2')
  await expect(entryOf(page, 'beetle-sweep').getByRole('button', { name: '接取清掃甲蟲' })).toBeVisible()
  await expect(entryOf(page, 'dust-gathering').getByTestId('quest-status')).toHaveText('等級不足：需要 3 級才能接取')
  await expect(entryOf(page, 'dust-gathering').getByRole('button')).toHaveCount(0)
})

test('接取任務：顯示進度與放棄鈕；已有進行中的任務時再接另一個被拒並說明原因；J 視窗的放棄要確認，取消不放棄、確認才放棄', async ({ page }) => {
  await open(page)

  await clickNpc(page, 'elder')
  await entryOf(page, 'beetle-sweep').getByRole('button', { name: '接取清掃甲蟲' }).click()

  await expect(entryOf(page, 'beetle-sweep')).toHaveAttribute('data-status', 'active')
  await expect(entryOf(page, 'beetle-sweep').getByRole('button', { name: '放棄清掃甲蟲' })).toBeVisible()
  await expect.poll(() => messagesOf(page)).toContain('接取了任務：清掃甲蟲')

  await entryOf(page, 'dust-gathering').getByRole('button', { name: '接取收集鱗粉' }).click()
  await expect(questWindow(page).getByRole('status')).toHaveText('已經有進行中的等級任務：先完成或放棄它')

  await page.keyboard.press('KeyJ')
  const log = page.getByRole('dialog', { name: '任務紀錄' })
  await expect(log.getByTestId('quest-active')).toHaveCount(1)
  await expect(log.getByTestId('quest-active').getByTestId('quest-objective')).toHaveText('擊殺 灰燼甲蟲　0／2')
  await expect(log.getByTestId('quest-done')).toHaveCount(0)

  await log.getByRole('button', { name: '放棄清掃甲蟲' }).click()
  const confirm = page.getByRole('dialog', { name: '確認放棄任務' })
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(confirm).toHaveCount(0)
  expect((await snapshotOf(page)).quests.find(quest => quest.id === 'beetle-sweep')?.status).toBe('active')

  await log.getByRole('button', { name: '放棄清掃甲蟲' }).click()
  await page.getByRole('dialog', { name: '確認放棄任務' }).getByRole('button', { name: '確認放棄任務' }).click()

  await expect(log.getByTestId('quest-active')).toHaveCount(0)
  expect((await snapshotOf(page)).quests.find(quest => quest.id === 'beetle-sweep')?.status).toBe('available')
  await expect.poll(() => messagesOf(page)).toContain('放棄了任務：清掃甲蟲')
})

test('擊殺型任務：真的打倒一隻灰燼甲蟲，訊息欄顯示目標達成；回報領獎勵後列在 J 視窗的已完成', async ({ page }) => {
  await open(page, { player: { mapId: 'field', ...fieldEntrance }, quests: { 'beetle-sweep': { state: 'active', kills: 1 } } })
  const { monsters } = await snapshotOf(page)
  const beetle = monsters.find(monster => monster.kind === 'ash-beetle' && monster.x === 37 && monster.y === 2)
  if (!beetle) throw new Error('野外的 (37, 2) 沒有灰燼甲蟲')

  await clickTile(page, beetle)

  await expect.poll(async () => (await messagesOf(page)).includes('任務「清掃甲蟲」目標達成（2／2），回去回報吧'), { timeout: 30_000 }).toBe(true)
  expect((await snapshotOf(page)).quests.find(quest => quest.id === 'beetle-sweep')).toMatchObject({ status: 'ready', progress: 2, required: 2 })
})

test('回報任務：領到獎勵、任務變已完成、不能再接；J 視窗下方列出已完成的任務名稱', async ({ page }) => {
  await open(page, { quests: { 'beetle-sweep': { state: 'active', kills: 2 } } })

  await clickNpc(page, 'elder')
  await expect(entryOf(page, 'beetle-sweep').getByTestId('quest-status')).toHaveText('目標達成，可以回報')
  await entryOf(page, 'beetle-sweep').getByRole('button', { name: '回報清掃甲蟲' }).click()

  await expect(entryOf(page, 'beetle-sweep')).toHaveAttribute('data-status', 'done')
  await expect(entryOf(page, 'beetle-sweep').getByRole('button')).toHaveCount(0)
  await expect.poll(() => messagesOf(page)).toContain('完成了任務：清掃甲蟲，獲得 HP 藥水 ×2')
  expect((await snapshotOf(page)).inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'hp-potion', quantity: 2 }])

  await page.keyboard.press('KeyJ')
  const log = page.getByRole('dialog', { name: '任務紀錄' })
  await expect(log.getByTestId('quest-done')).toHaveText(['清掃甲蟲'])
  await expect(log.getByTestId('quest-active')).toHaveCount(0)
})

test('收集型任務與任務道具：進度看背包裡的數量、背包標示任務道具、丟棄被拒；收齊後回報消耗道具', async ({ page }) => {
  await open(page, { inventory: { ...wardenSave().inventory, pack: [{ itemId: 'moth-dust', quantity: 1 }] }, quests: { 'dust-gathering': { state: 'active', kills: 0 } } })

  await page.keyboard.press('Tab')
  await selectPackItem(page, '飛蛾鱗粉')
  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(bag.getByTestId('item-quest')).toHaveText('任務道具（不能賣、不能存、不能丟）')
  await expect(bag.getByRole('button', { name: '丟棄飛蛾鱗粉' })).toHaveCount(0)
  expect((await snapshotOf(page)).inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'moth-dust', quantity: 1 }])
  await page.keyboard.press('Tab')

  await clickNpc(page, 'elder')
  await expect(entryOf(page, 'dust-gathering').getByTestId('quest-objective')).toHaveText('收集 飛蛾鱗粉　1／2')
  await expect(entryOf(page, 'dust-gathering').getByRole('button', { name: '回報收集鱗粉' })).toHaveCount(0)
})

test('收集夠了：可以回報，消耗任務道具、領到獎勵', async ({ page }) => {
  await open(page, { inventory: { ...wardenSave().inventory, pack: [{ itemId: 'moth-dust', quantity: 2 }] }, quests: { 'dust-gathering': { state: 'active', kills: 0 } } })

  await clickNpc(page, 'elder')
  await entryOf(page, 'dust-gathering').getByRole('button', { name: '回報收集鱗粉' }).click()

  await expect(entryOf(page, 'dust-gathering')).toHaveAttribute('data-status', 'done')
  expect((await snapshotOf(page)).inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'mp-potion', quantity: 3 }])
})

test('跳過 41 級任務、收齊鹽玻璃時，J 指引玩家回引燈港找老引燈人', async ({ page }) => {
  const save = zoneFixture('ashhunter', 'dim-temple')
  await loadSave(page, {
    ...save,
    character: { ...save.character, level: 50, highestLevel: 50, unspentPoints: save.character.unspentPoints + 9 },
    player: { mapId: 'port', x: 11, y: 11 },
    visitedSettlements: [...save.visitedSettlements, 'port'],
    inventory: { ...save.inventory, pack: [...save.inventory.pack, { itemId: 'salt-glass', quantity: 6 }] },
    quests: { ...save.quests, 'ashhunter-salt-glass': { state: 'active', kills: 0 } },
  })
  expect((await snapshotOf(page)).quests.find(q => q.id === 'ashhunter-temple-wick')?.status).toBe('available')

  await page.keyboard.press('KeyJ')
  const log = page.getByRole('dialog', { name: '任務紀錄' })
  await expect(log.getByTestId('quest-active')).toHaveAttribute('data-status', 'ready')
  await expect(log.getByTestId('quest-objective')).toHaveText('收集 鹽玻璃　6／6')
  await expect(log.getByText('回報地點', { exact: true })).toBeVisible()
  await expect(log.getByText('引燈港　／　老引燈人', { exact: true })).toBeVisible()
})
