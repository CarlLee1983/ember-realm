import { expect, test, type Page } from '@playwright/test'
import { worldPoint, clickTile, defeatNearestMonster, enterField, snapshotOf, startNearLevelUp, useBaseRates, loadSave, wardenSave } from './support'

/** 野外入口附近（落腳點 (11, 1)）都是被動的灰燼甲蟲；站在這裡最近的怪還在畫面內。 */
const fieldEntrance = { x: 11, y: 1 }

async function enterBattle(page: Page) {
  await enterField(page)
  await useBaseRates(page)
}

test('走到怪旁點擊，角色追上去普攻，打倒後經驗增加，訊息欄顯示戰鬥訊息', async ({ page }) => {
  await enterBattle(page)
  const { monsters } = await snapshotOf(page)
  expect(monsters.slice(0, 5).map(monster => monster.name)).toEqual(Array.from({ length: 5 }, () => '灰燼甲蟲'))
  const [first] = monsters
  if (!first) throw new Error('場上沒有怪物')

  await clickTile(page, first)

  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(first.id)
  await expect.poll(async () => (await snapshotOf(page)).character?.exp, { timeout: 30_000 }).toBe(1)
  await expect.poll(() => page.evaluate(() => window.__ember!.messages())).toContain('獲得 1 點經驗')
  const messages = await page.evaluate(() => window.__ember!.messages())
  expect(messages.some(message => message.startsWith('你攻擊灰燼甲蟲'))).toBe(true)
  expect(messages).toContain('你擊倒了灰燼甲蟲')
  const distances = await page.evaluate(() => window.__ember!.attackDistances())
  expect(distances.length).toBeGreaterThan(0)
  // 出手時雙方在相鄰格的格心上：直線相鄰 1、斜角相鄰 √2。
  expect(Math.max(...distances)).toBeLessThanOrEqual(1.5)
})

test('建築在怪物前方淡出：點擊可見的怪物可鎖定，改點地面不會觸發攻擊', async ({ page }) => {
  // 從建築旁讀檔，在甲蟲走出遮擋範圍前固定點擊畫面。
  await page.clock.install()
  await loadSave(page, wardenSave({ player: { mapId: 'field', x: 16, y: 1 } }))
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const behind = await worldPoint(page, 'field', { x: 21, y: 4 })
  const beetle = (await snapshotOf(page)).monsters.find(m => m.id === 5)
  expect(beetle).toMatchObject({ ...behind, kind: 'ash-beetle' })

  // 地面只隔一格。每次點擊後只推進兩幀，在角色抵達前檢查指令。
  await clickTile(page, behind)
  await page.clock.runFor(32)
  expect((await snapshotOf(page)).player.target).toBe(5)
  const ground = await worldPoint(page, 'field', { x: 17, y: 1 })
  await clickTile(page, ground)
  await page.clock.runFor(32)
  expect((await snapshotOf(page)).player).toMatchObject({ destination: ground, target: null })
})

test('攻擊途中點地面會中斷攻擊，改成移動', async ({ page }) => {
  await enterBattle(page)
  const [first] = (await snapshotOf(page)).monsters
  if (!first) throw new Error('場上沒有怪物')
  await clickTile(page, first)
  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(first.id)

  const entrance = await worldPoint(page, 'field', fieldEntrance)
  await clickTile(page, entrance)

  await expect.poll(async () => (await snapshotOf(page)).player.target).toBeNull()
  await expect
    .poll(async () => (await snapshotOf(page)).player, { timeout: 15_000 })
    .toMatchObject({ ...entrance, destination: null })
})

test('角色資訊視窗開著時隨戰鬥即時更新；30 級以前升級不給屬性點，視窗沒有分配按鈕', async ({ page }) => {
  await enterBattle(page)
  await startNearLevelUp(page)
  const characterWindow = page.getByRole('dialog', { name: '角色資訊' })
  await page.keyboard.press('KeyC')
  await expect(page.getByTestId('info-exp')).toHaveText('1,490 / 1,500　99.3%')
  await expect(characterWindow.getByRole('button', { name: /增加/ })).toHaveCount(0)

  await defeatNearestMonster(page)
  await expect(page.getByTestId('info-level')).toHaveText('2')
  await expect(page.getByTestId('info-exp')).toHaveText(/^4 \/ [\d,]+　0\.\d%$/)
  await expect(page.getByTestId('info-hp')).toHaveText('120 / 120')
  await characterWindow.getByRole('button', { name: '屬性' }).click()
  await expect(page.getByTestId('remaining')).toHaveText('0')
  await expect(characterWindow.getByRole('button', { name: /增加/ })).toHaveCount(0)
  expect(await page.evaluate(() => window.__ember!.messages().some(message => message.startsWith('升級了！')))).toBe(true)
  expect((await snapshotOf(page)).character).toMatchObject({ level: 2, unspentPoints: 0 })
})
