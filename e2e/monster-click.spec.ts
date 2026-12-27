import { expect, test, type Page } from '@playwright/test'
import { loadSave, noGear, snapshotOf, wardenSave, fieldEntrance } from './support'

/** 灰燼甲蟲本身的點選範圍左右各約 13，這個點落在牠旁邊的地面。 */
const beside = 20

async function beetleAt(page: Page, dx: number) {
  return page.evaluate(offset => {
    const scene = window.__ember!
    const { player, monsters } = scene.snapshot()
    const distance = (m: { x: number; y: number }) => Math.hypot(m.x - player.x, m.y - player.y)
    const [beetle] = monsters.filter(m => m.kind === 'ash-beetle').sort((a, b) => distance(a) - distance(b))
    const scale = document.querySelector('canvas')!.getBoundingClientRect().width / 960
    const { x, y } = scene.clientPointOf(beetle)
    return { id: beetle.id, x: x + offset * scale, y: y - 8 * scale }
  }, dx)
}

for (const [width, height] of [[1440, 810], [960, 540]] as const) {
  test(`${width}×${height} 點在甲蟲旁邊會攻擊牠，指過去就先標出來；再遠一點才是走路`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.clock.install()
    await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance } }))
    await page.clock.pauseAt(new Date(Date.now() + 1000))
    const canvas = page.locator('canvas').first()

    const near = await beetleAt(page, beside)
    await page.mouse.move(near.x, near.y)
    await page.clock.runFor(32)
    await expect(canvas).toHaveClass(/attack-hover/)
    await page.mouse.click(near.x, near.y)
    await page.clock.runFor(32)
    expect((await snapshotOf(page)).player.target).toBe(near.id)

    const away = await beetleAt(page, beside + 20)
    await page.mouse.move(away.x, away.y)
    await page.clock.runFor(32)
    await expect(canvas).not.toHaveClass(/attack-hover/)
    // 追擊時鏡頭會跟著角色移動，滑過後用同一隻甲蟲當下的位置重算點擊座標。
    const ground = await beetleAt(page, beside + 20)
    expect(ground.id).toBe(near.id)
    await page.mouse.click(ground.x, ground.y)
    await page.clock.runFor(32)
    expect((await snapshotOf(page)).player.target).toBeNull()
  })
}

/** 在甲蟲旁一格放道具並凍結時間，回傳落在甲蟲本體之外、道具與補足範圍重疊處的點擊座標。 */
async function dropBesideBeetle(page: Page, overrides: Record<string, unknown> = {}) {
  const player = { mapId: 'field', ...fieldEntrance }
  await page.clock.install()
  await loadSave(page, wardenSave({ player }))
  const { player: at, monsters } = await snapshotOf(page)
  const distance = (m: { x: number; y: number }) => Math.hypot(m.x - at.x, m.y - at.y)
  const [beetle] = monsters.filter(m => m.kind === 'ash-beetle').sort((a, b) => distance(a) - distance(b))
  const drop = { mapId: 'field', x: Math.round(beetle.x) - at.x + player.x + 1, y: Math.round(beetle.y) - at.y + player.y, remainingMs: 60_000,
    loot: { kind: 'item', itemId: 'ash-shell', quantity: 1 } }
  await loadSave(page, wardenSave({ player, groundItems: [drop], ...overrides }))
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const [item] = (await snapshotOf(page)).groundItems
  const target = await page.evaluate(({ item, beetle }) => {
    const scene = window.__ember!
    const scale = document.querySelector('canvas')!.getBoundingClientRect().width / 960
    const loot = scene.clientPointOfGroundItem(item)!
    const foot = scene.clientPointOf(scene.snapshot().monsters.find(m => m.id === beetle)!)
    const point = { x: loot.x - 12 * scale, y: loot.y - 8 * scale }
    return { ...point, dx: (point.x - foot.x) / scale }
  }, { item: item.id, beetle: beetle.id })
  expect(Math.abs(target.dx)).toBeGreaterThan(14)
  expect(Math.abs(target.dx)).toBeLessThan(24)
  return { ...target, item: item.id, beetle: beetle.id }
}

test('掉在甲蟲旁邊的道具仍點得到，不會變成攻擊', async ({ page }) => {
  const at = await dropBesideBeetle(page)
  await page.mouse.click(at.x, at.y)
  await page.clock.runFor(32)
  expect((await snapshotOf(page)).player).toMatchObject({ pickupTarget: at.item, target: null })
})

test('替同伴選目標時，甲蟲旁的掉落物不會擋住點選', async ({ page }) => {
  const at = await dropBesideBeetle(page, { companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 30 * 60_000 }] })
  await page.getByRole('button', { name: '攻擊爐邊刀手' }).click()
  await page.mouse.click(at.x, at.y)
  await page.clock.runFor(32)
  const { companions, player } = await snapshotOf(page)
  expect(companions[0].target).toBe(at.beetle)
  expect(player).toMatchObject({ pickupTarget: null, target: null })
})

test('超重不能攻擊時，點甲蟲旁的地面仍走得開', async ({ page }) => {
  await page.clock.install()
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance },
    inventory: { ...noGear, gold: 0, pack: [{ itemId: 'ash-shell', quantity: 1100 }] } }))
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  expect((await snapshotOf(page)).inventory.load).toBe('overloaded')
  const near = await beetleAt(page, beside)
  await page.mouse.click(near.x, near.y)
  await page.clock.runFor(32)
  const { player } = await snapshotOf(page)
  expect(player.target).toBeNull()
  expect(player.destination).not.toBeNull()
})
