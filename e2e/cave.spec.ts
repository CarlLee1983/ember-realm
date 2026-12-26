import { expect, test, type Page } from '@playwright/test'
import { gateTo, landing } from '../src/core/test-places'
import { clickTile, loadSave, snapshotOf, wardenSave } from './support'

// (16,14) 的鏽劍骷髏上身在前方岩壁後面；玩家站在牠的視距外，牠才不會走出來。
test('站在岩石後面的怪物照樣點得到', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', x: 22, y: 8 } }))
  const spawn = { x: 16, y: 14 }
  const monster = (await snapshotOf(page)).monsters.find(other => other.x === spawn.x && other.y === spawn.y)
  expect(monster?.kind).toBe('rust-skeleton')
  const feet = await page.evaluate(tile => window.__ember!.clientPointOf(tile), spawn)
  await page.mouse.click(feet.x, feet.y - 36)
  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(monster!.id)
})

// (29,9) 的掉落物整個壓在前方岩壁後面。
test('被岩石蓋住的掉落物仍看得到，也點得到撿得起來', async ({ page }) => {
  const at = { mapId: 'dungeon', x: 29, y: 9 }
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', x: 27, y: 11 }, groundItems: [{ ...at, remainingMs: 600_000, loot: { kind: 'gold', amount: 7 } }] }))
  await expect.poll(() => page.evaluate(() => window.__ember!.land().veiledItems)).toBe(1)
  const [item] = (await snapshotOf(page)).groundItems
  const point = (await page.evaluate(id => window.__ember!.clientPointOfGroundItem(id), item!.id))!
  await page.mouse.click(point.x, point.y - 8)
  await expect.poll(async () => (await snapshotOf(page)).inventory.gold).toBe(7)
})

/** 岩壁圖塊晚一點才到，才分得出畫面是不是等到它。 */
const slowRocks = (page: Page) => page.route(/detail\/caves\/\w+\/-?\d+_-?\d+\.webp/, async route => {
  await new Promise(resolve => setTimeout(resolve, 1500))
  await route.continue()
})

const land = (page: Page) => page.evaluate(() => window.__ember!.land())

test('進場遮罩等第一批岩壁圖塊到了才撤', async ({ page }) => {
  await slowRocks(page)
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...landing('field', 'dungeon') } }))
  const report = await land(page)
  expect(report.rock).toMatchObject({ pending: 0 })
  expect(report.rock!.pixels).toBeGreaterThan(0)
})

// `cave.test.ts` 的上限 170 MB 扣掉整層共用的陰影圖、土路圖與貼圖約 39 MB；混用樓層的石磚地面整張畫就超過。
for (const [label, mapId, from] of [['3F', 'crypt', 'vault'], ['礦坑 2F', 'shaft', 'core']] as const) {
  test(`${label} 石磚與洞窟混用，地面照樣隨鏡頭分塊`, async ({ page }) => {
    await loadSave(page, wardenSave({ player: { mapId, ...landing(from, mapId) } }))
    await expect.poll(async () => (await land(page)).rock.pixels).toBeGreaterThan(0)
    const report = await land(page)
    expect(report.ground).toBeGreaterThan(0)
    expect((report.ground + report.rock!.pixels) * 4).toBeLessThan(130 * 1000 * 1000)
  })
}

test('換樓層時先蓋住畫面，岩壁到了才露出來', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...landing('foundry', 'dungeon') } }))
  await slowRocks(page)
  await clickTile(page, gateTo('dungeon', 'foundry').at)
  await expect.poll(() => snapshotOf(page).then(s => s.mapId), { timeout: 15_000 }).toBe('foundry')
  expect((await land(page)).veiled).toBe(true)
  await expect.poll(async () => (await land(page)).veiled, { timeout: 15_000 }).toBe(false)
  expect((await land(page)).rock).toMatchObject({ pending: 0 })
})
