import { errors, expect, test, type Page } from '@playwright/test'
import type { Tile } from '../../src/core/map'
import { clickTile, loadSave, snapshotOf, wardenSave } from '../../e2e/support'

const quantile = (values: readonly number[], q: number) => [...values].sort((a, b) => a - b)[Math.floor(values.length * q)]!

interface Floor {
  readonly label: string
  readonly mapId: string
  /** 起點是從這張圖走進來的落腳點，終點是從另一張圖走進來的。 */
  readonly from: string
  readonly to: string
}

const floors: readonly Floor[] = [
  { label: '1F', mapId: 'dungeon', from: 'field', to: 'south' },
  { label: '3F', mapId: 'crypt', from: 'foundry', to: 'vault' },
  { label: '礦坑 1F', mapId: 'mine', from: 'wastes', to: 'shaft' },
  { label: '礦坑 2F', mapId: 'shaft', from: 'mine', to: 'core' },
  { label: '礦坑 3F', mapId: 'core', from: 'shaft', to: 'boss' },
  { label: '聖殿 1F', mapId: 'temple', from: 'canyon', to: 'sanctum' },
  { label: '聖殿 2F', mapId: 'sanctum', from: 'temple', to: 'altar' },
  { label: '聖殿 3F', mapId: 'altar', from: 'sanctum', to: 'boss' },
  { label: '水道 1F', mapId: 'sluice', from: 'dock', to: 'cistern' },
  { label: '閥室 2F', mapId: 'cistern', from: 'sluice', to: 'boss' },
  { label: '回燈 1F', mapId: 'tower', from: 'sluice', to: 'tower-2f' },
  { label: '回燈 2F', mapId: 'tower-2f', from: 'tower', to: 'tower-3f' },
  { label: '回燈 6F', mapId: 'tower-6f', from: 'tower-5f', to: 'tower-top' },
  { label: '回燈 7F', mapId: 'tower-top', from: 'tower-6f', to: 'boss' },
]

/** 兩個樓口落腳點之間的最短路。落腳點取自受測版本自己的地圖資料，格局改了也照樣走得完。 */
function mainPath(page: Page, floor: Floor): Promise<Tile[]> {
  return page.evaluate(async ({ mapId, from, to }) => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { world } = await load('/src/data/world.ts') as typeof import('../../src/data/world')
    const { isWalkable } = await load('/src/core/map.ts') as typeof import('../../src/core/map')
    const map = world.maps[mapId]!
    const landing = (other: string) => world.maps[other]!.portals.find(portal => portal.to === mapId)!.arrival
    const key = ({ x, y }: { x: number; y: number }) => x + ',' + y
    const exits = new Set(map.portals.map(({ at }) => key(at)))
    const start = landing(from)
    // 地城南口在舊版通餘燼渡，大陸版則與北口同通野外。以落腳點的列區分兩端。
    const goal = to === 'south'
      ? Object.values(world.maps).flatMap(other => other.portals.filter(p => p.to === mapId).map(p => p.arrival))
        .reduce((south, tile) => tile.y > south.y ? tile : south)
      : to === 'boss' ? { x: map.bossSpawns[0]!.at.x - 1, y: map.bossSpawns[0]!.at.y + 10 } : landing(to)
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
    throw new Error(`${mapId} 的兩個樓口之間走不通`)
  }, floor)
}

async function walk(page: Page, route: readonly Tile[]) {
  for (const tile of route) {
    // 落點站著怪時會變成攻擊，路也可能被怪擋住，所以每 1.5 秒沒走到就換旁邊一格再點。
    for (let attempt = 0; ; attempt++) {
      if (attempt === 10) throw new Error(`走不到 (${tile.x}, ${tile.y})`)
      // 大型怪的圖蓋住身後幾格，只換左右會一直點到同一隻。
      const [dx, dy] = ([[0, 0], [1, 0], [-1, 0], [0, 1], [1, 1], [0, 2]] as const)[attempt % 6]!
      await clickTile(page, { x: tile.x + dx, y: tile.y + dy })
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

for (const floor of floors) test(`地城 ${floor.label} 走動幀率`, async ({ page }) => {
  await page.goto('/')
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  })
  expect(gpu, '瀏覽器沒有用到 GPU，量到的數字不能比').not.toMatch(/^$|swiftshader|software/i)

  const path = await mainPath(page, floor)
  // 每六格一個落點，下一個落點都在畫面內。走到另一頭再走回來。
  const forward = path.filter((_, i) => i > 0 && (i % 6 === 0 || i === path.length - 1))
  const route = [...forward, ...forward.slice(0, -1).reverse(), path[0]!]

  await loadSave(page, wardenSave({ player: { mapId: floor.mapId, ...path[0]! } }))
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
  expect((await snapshotOf(page)).mapId).toBe(floor.mapId)

  const frames = samples.map(({ frame }) => frame)
  const total = frames.reduce((sum, ms) => sum + ms, 0)
  const land = await page.evaluate(() => window.__ember!.land())
  console.log(JSON.stringify({
    floor: floor.label, dpr: await page.evaluate(() => devicePixelRatio),
    fps: +(1000 * frames.length / total).toFixed(1),
    frameP95Ms: +quantile(frames, .95).toFixed(1),
    updateMedianMs: +quantile(samples.map(({ update }) => update), .5).toFixed(1),
    seconds: +(total / 1000).toFixed(1),
    groundMB: +((land.ground * 4) / (1024 * 1024)).toFixed(1),
    rockMB: +(((land.rock?.pixels ?? 0) * 4) / (1024 * 1024)).toFixed(1),
    monsters: `${land.monsters}/${land.simulatedMonsters}`,
    steps: 2 * (path.length - 1), gpu,
  }))
})
