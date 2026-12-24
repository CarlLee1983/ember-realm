import { errors, expect, test, type Page } from '@playwright/test'
import type { Tile } from '../../src/core/map'
import { clickTile, loadSave, snapshotOf, wardenSave } from '../../e2e/support'

const quantile = (values: readonly number[], q: number) => [...values].sort((a, b) => a - b)[Math.floor(values.length * q)]!

/** 地城 1F 北口到南口的最短路。落腳點取自受測版本自己的地圖資料，格局改了也照樣走得完。 */
function mainPath(page: Page): Promise<Tile[]> {
  return page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { world } = await load('/src/data/world.ts') as typeof import('../../src/data/world')
    const { isWalkable } = await load('/src/core/map.ts') as typeof import('../../src/core/map')
    const map = world.maps.dungeon!
    const landing = (from: string) => world.maps[from]!.portals.find(portal => portal.to === 'dungeon')!.arrival
    const key = ({ x, y }: { x: number; y: number }) => x + ',' + y
    const exits = new Set(map.portals.map(({ at }) => key(at)))
    const start = landing('field'), goal = landing('ferry')
    const paths = [[start]], seen = new Set([key(start)])
    for (const path of paths) {
      const { x, y } = path.at(-1)!
      if (x === goal.x && y === goal.y) return path
      for (const next of [{ x, y: y + 1 }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y - 1 }]) {
        if (seen.has(key(next)) || exits.has(key(next)) || !isWalkable(map, next)) continue
        seen.add(key(next))
        paths.push([...path, next])
      }
    }
    throw new Error('地城 1F 北口走不到南口')
  })
}

async function walk(page: Page, route: readonly Tile[]) {
  for (const tile of route) {
    // 落點站著怪時會變成攻擊，路也可能被怪擋住，所以每 1.5 秒沒走到就換旁邊一格再點。
    for (let attempt = 0; ; attempt++) {
      if (attempt === 10) throw new Error(`走不到 (${tile.x}, ${tile.y})`)
      await clickTile(page, { x: tile.x + [0, 1, -1][attempt % 3]!, y: tile.y })
      if (await page.evaluate(() => window.__ember!.snapshot().player.target) !== null) continue
      // 走到剩兩格就點下一段，全程不停步。
      const near = await page.waitForFunction(goal => {
        const { x, y } = window.__ember!.snapshot().player
        return Math.max(Math.abs(x - goal.x), Math.abs(y - goal.y)) <= 2
      }, tile, { polling: 100, timeout: 1500 + 1500 * attempt }).then(() => true, (error: unknown) => {
        if (error instanceof errors.TimeoutError) return false
        throw error
      })
      if (near) break
    }
  }
}

test('地城 1F 走動幀率', async ({ page }) => {
  await page.goto('/')
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  })
  expect(gpu, '瀏覽器沒有用到 GPU，量到的數字不能比').not.toMatch(/^$|swiftshader|software/i)

  const path = await mainPath(page)
  // 每六格一個落點，下一個落點都在畫面內。走到南口再走回來。
  const southward = path.filter((_, i) => i > 0 && (i % 6 === 0 || i === path.length - 1))
  const route = [...southward, ...southward.slice(0, -1).reverse(), path[0]!]

  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...path[0]! } }))
  // 亂數固定成必定落空，路上的怪追上來也打不死人。
  await page.evaluate(() => window.__ember!.forceRandom(.999))
  await page.waitForTimeout(3000)

  await page.evaluate(() => {
    const samples: { frame: number; update: number }[] = []
    let last: number | undefined
    const tick = (now: number) => {
      if (last !== undefined) samples.push({ frame: now - last, update: window.__ember!.land().updateMs })
      last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    Object.assign(window, { walkSamples: samples })
  })
  await walk(page, route)
  const samples = await page.evaluate(() => (window as unknown as { walkSamples: { frame: number; update: number }[] }).walkSamples)
  expect((await snapshotOf(page)).mapId).toBe('dungeon')

  const frames = samples.map(({ frame }) => frame)
  const total = frames.reduce((sum, ms) => sum + ms, 0)
  const land = await page.evaluate(() => window.__ember!.land())
  console.log(JSON.stringify({
    fps: +(1000 * frames.length / total).toFixed(1),
    frameP95Ms: +quantile(frames, .95).toFixed(1),
    updateMedianMs: +quantile(samples.map(({ update }) => update), .5).toFixed(1),
    seconds: +(total / 1000).toFixed(1),
    monsters: `${land.monsters}/${land.simulatedMonsters}`,
    steps: 2 * (path.length - 1), gpu,
  }))
})
