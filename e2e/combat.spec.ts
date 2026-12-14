import { expect, test } from '@playwright/test'
import { clickTile, defeatNearestMonster, enterField, snapshotOf, useBaseRates, useExpRate, walkTo } from './support'

/** 野外入口附近（落腳點 (11, 1)）都是被動的灰燼甲蟲；站在這裡最近的怪還在畫面內。 */
const fieldEntrance = { x: 11, y: 1 }

test.beforeEach(async ({ page }) => {
  await enterField(page)
  await useBaseRates(page)
})

test('走到怪旁點擊，角色追上去普攻，打倒後經驗增加，訊息欄顯示戰鬥訊息', async ({ page }) => {
  const { monsters } = await snapshotOf(page)
  expect(monsters.slice(0, 5).map(monster => monster.name)).toEqual(Array.from({ length: 5 }, () => '灰燼甲蟲'))
  const [first] = monsters
  if (!first) throw new Error('場上沒有怪物')

  await clickTile(page, first)

  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(first.id)
  await expect.poll(async () => (await snapshotOf(page)).character?.exp, { timeout: 30_000 }).toBe(6)
  const messages = await page.evaluate(() => window.__ember!.messages())
  expect(messages.some(message => message.startsWith('你攻擊灰燼甲蟲'))).toBe(true)
  expect(messages).toContain('你擊倒了灰燼甲蟲')
  expect(messages).toContain('獲得 6 點經驗')
  const distances = await page.evaluate(() => window.__ember!.attackDistances())
  expect(distances.length).toBeGreaterThan(0)
  // 出手時雙方在相鄰格的格心上：直線相鄰 1、斜角相鄰 √2。
  expect(Math.max(...distances)).toBeLessThanOrEqual(1.5)
})

test('被建築擋住的怪物：點擊當作點地面，不會觸發攻擊', async ({ page }) => {
  await walkTo(page, { x: 16, y: 1 })
  const hidden = (await snapshotOf(page)).monsters.find(monster => monster.x === 21 && monster.y === 4)
  if (!hidden) throw new Error('場上沒有怪物')

  await clickTile(page, hidden)

  await expect.poll(async () => (await snapshotOf(page)).player.destination).toEqual({ x: 21, y: 4 })
  expect((await snapshotOf(page)).player.target).toBeNull()
})

test('攻擊途中點地面會中斷攻擊，改成移動', async ({ page }) => {
  const [first] = (await snapshotOf(page)).monsters
  if (!first) throw new Error('場上沒有怪物')
  await clickTile(page, first)
  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(first.id)

  await clickTile(page, fieldEntrance)

  await expect.poll(async () => (await snapshotOf(page)).player.target).toBeNull()
  await expect
    .poll(async () => (await snapshotOf(page)).player, { timeout: 15_000 })
    .toMatchObject({ ...fieldEntrance, destination: null })
})

test('角色資訊視窗開著時隨戰鬥即時更新；升級後預覽並確認分配屬性點，數值改變', async ({ page }) => {
  await useExpRate(page, 20)
  const characterWindow = page.getByRole('dialog', { name: '角色資訊' })
  await page.keyboard.press('KeyC')
  await expect(page.getByTestId('info-exp')).toHaveText('0')
  await expect(characterWindow.getByRole('button', { name: /增加/ })).toHaveCount(0)

  await defeatNearestMonster(page)
  await expect(page.getByTestId('info-exp')).toHaveText('120')
  await expect(page.getByTestId('info-level')).toHaveText('1')

  await defeatNearestMonster(page)
  await defeatNearestMonster(page)
  await expect(page.getByTestId('info-level')).toHaveText('2')
  await expect(page.getByTestId('info-exp')).toHaveText('110')
  await expect(page.getByTestId('info-hp')).toHaveText('120 / 120')
  await expect(page.getByTestId('remaining')).toHaveText('1')
  expect(await page.evaluate(() => window.__ember!.messages().some(message => message.startsWith('升級了！')))).toBe(true)

  await expect(page.getByTestId('stat-attack')).toHaveText('16')
  await page.getByRole('button', { name: '增加力量' }).click()
  await expect(page.getByTestId('attribute-str')).toHaveText('15')
  await expect(page.getByTestId('stat-attack')).toHaveText('17')
  expect((await snapshotOf(page)).character).toMatchObject({ attributes: { str: 14 }, unspentPoints: 1 })
  await page.getByRole('button', { name: '確認分配' }).click()

  await expect(page.getByTestId('remaining')).toHaveText('0')
  await expect(page.getByTestId('attribute-str')).toHaveText('15')
  await expect(page.getByTestId('stat-attack')).toHaveText('17')
  expect((await snapshotOf(page)).character).toMatchObject({ attributes: { str: 15 }, unspentPoints: 0, derived: { attack: 17 } })
})
