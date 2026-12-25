import { expect, test } from '@playwright/test'
import { landing, nextTo } from '../src/core/test-places'
import { worldPoint, clickTile, loadSave, messagesOf, snapshotOf, walkThroughPortal, wardenSave, fieldEntrance, fieldNorthGate } from './support'

const hud = (page: Parameters<typeof loadSave>[0]) => page.evaluate(() => window.__ember!.hud())

test('首領狀態一行字：在首領所在的地圖顯示「在場」或「N 分鐘後再現」，離開那張地圖就消失', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance }, bossRespawns: { 'deep-field-boss': 150_000 } }))

  await expect.poll(async () => (await hud(page)).boss).toBe('首領 灰燼巢母：在場　首領 灰燼狼王：3 分鐘後再現')

  await expect(page.locator('.boss-encounter')).toBeHidden()
  await walkThroughPortal(page, fieldNorthGate, 'town')

  await expect.poll(async () => (await hud(page)).boss).toBe('')
})

test('計時中的地城首領不在場，只顯示再現時間', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'vault', ...landing('crypt', 'vault') }, bossRespawns: { 'dungeon-boss': 400_000 } }))

  await expect.poll(async () => (await hud(page)).boss).toBe('首領 熔鐵巨像：7 分鐘後再現')
  expect((await snapshotOf(page)).monsters.some(monster => monster.boss)).toBe(false)
})

test('首領前搖的範圍預警：開始施法時地面標出格子、訊息欄提示，結算後標記消失', async ({ page }) => {
  test.setTimeout(90_000)
  const strong = { ...wardenSave().character, level: 15, highestLevel: 15 }
  await loadSave(page, wardenSave({ character: strong, player: nextTo('vault', 'forge-colossus') }))
  await page.evaluate(() => window.__ember!.forceRandom(0))

  await clickTile(page, (await snapshotOf(page)).monsters.find(m => m.kind === 'forge-colossus')!)

  await expect.poll(async () => (await hud(page)).warning.started, { timeout: 30_000 }).toBeGreaterThan(0)
  await expect.poll(async () => (await hud(page)).warning.tiles.length).toBeGreaterThan(0)
  await expect.poll(() => messagesOf(page)).toContain('熔鐵巨像開始施放熔鐵崩震，快離開範圍')
  await expect.poll(async () => (await hud(page)).warning.tiles.length, { timeout: 10_000 }).toBe(0)
  await expect.poll(() => messagesOf(page)).toContain('熔鐵巨像施放了熔鐵崩震')
})

test('在共用的野外跨過近野外與野外深處的邊界：訊息欄顯示進入野外深處與等級段', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', x: 45, y: 35 } }))
  expect((await snapshotOf(page)).zone).toMatchObject({ id: 'near-field' })

  await clickTile(page, await worldPoint(page, 'field', { x: 43, y: 37 }))

  await expect.poll(async () => (await snapshotOf(page)).zone?.id).toBe('deep-field')
  await expect.poll(() => messagesOf(page)).toContain('進入野外深處（5 到 10 級）')
})

test('靠近灰燼巢母只登場一次，名號收起後保留血條，未開戰也會巡行', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', x: 15, y: 33 } }))
  await expect.poll(() => page.evaluate(() => window.__ember!.audio().loaded)).toBe(true)
  await clickTile(page, await worldPoint(page, 'field', { x: 9, y: 33 }))
  const bar = page.getByRole('meter', { name: '灰燼巢母' })
  await expect(bar).toBeVisible({ timeout: 12000 })
  const mother = async () => (await snapshotOf(page)).monsters.find(m => m.kind === 'ash-broodmother')!
  const first = await mother()
  await expect(bar).toHaveAttribute('aria-valuenow', String(first.maxHp))
  await expect.poll(async () => {
    const next = await mother()
    return next.x !== first.x || next.y !== first.y
  }, { timeout: 10000 }).toBe(true)
  await expect(page.locator('.boss-encounter')).toHaveClass('boss-encounter')
  await expect(bar).toBeVisible()
  expect((await mother()).mode).toBe('idle')
  expect(await page.evaluate(() => window.__ember!.audio().cues['boss-entrance'])).toBe(1)
})
