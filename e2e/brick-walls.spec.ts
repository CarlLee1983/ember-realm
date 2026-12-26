import { expect, test, type Page } from '@playwright/test'
import { isWalkable, terrainAt, type Tile } from '../src/core/map'
import { world } from '../src/data/world'
import { caveFloor } from '../src/data/caves'
import { caveZone, gateCells, gatePosts } from '../src/render/cave-zone'
import { loadSave, snapshotOf, wardenSave } from './support'

const land = (page: Page) => page.evaluate(() => window.__ember!.land())

const walled = (mapId: string, { x, y }: Tile, offsets: readonly (readonly [number, number])[]) =>
  offsets.every(([dx, dy]) => terrainAt(world.maps[mapId]!, { x: x + dx, y: y + dy }) === 'building')

/** 往畫面上方退 n 格。 */
function above(mapId: string, { x, y }: Tile, n: number): Tile {
  const tile = { x: x - n, y: y - n }
  if (!isWalkable(world.maps[mapId]!, tile)) throw new Error(`(${tile.x}, ${tile.y}) 不能站`)
  return tile
}

/** 廢牆格上立著會淡出的認路物件，離它遠一點的位置才只量得到牆。 */
const nearRuin = (mapId: string, { x, y }: Tile) => Array.from({ length: 81 }, (_, i) => ({ x: x - 4 + i % 9, y: y - 4 + Math.floor(i / 9) }))
  .some(tile => terrainAt(world.maps[mapId]!, tile) === 'ruin')

/** 前方三格都是石磚牆、上方兩格站得人、附近沒有認路物件的第一個可走格；混用樓層取石磚區的。 */
function behindWall(mapId: string): Tile {
  const map = world.maps[mapId]!, inCave = caveZone(map, mapId)
  for (let y = 2; y < map.height; y++) for (let x = 2; x < map.width; x++) {
    if (isWalkable(map, { x, y }) && isWalkable(map, { x: x - 2, y: y - 2 }) && !inCave(x + 1, y + 1) && !nearRuin(mapId, { x, y }) && walled(mapId, { x, y }, [[1, 0], [0, 1], [1, 1]])) return { x, y }
  }
  throw new Error(`${mapId} 沒有被牆擋住的可走格`)
}

test('4F 站在石磚牆後面的怪物照樣點得到', async ({ page }) => {
  // 身前與右側都是石磚牆的鉚工；玩家站在牠的視距外，牠才不會走出來。
  const spawn = world.maps.vault!.monsterSpawns.find(({ kind, at }) => kind === 'riveter' && walled('vault', at, [[1, 0], [0, 1]]))!.at
  await page.clock.install()
  await loadSave(page, wardenSave({ player: { mapId: 'vault', ...above('vault', spawn, 6) } }))
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const monster = (await snapshotOf(page)).monsters.find(other => other.x === spawn.x && other.y === spawn.y)
  expect(monster?.kind).toBe('riveter')
  const feet = await page.evaluate(tile => window.__ember!.clientPointOf(tile), spawn)
  const scale = (await page.locator('canvas').first().boundingBox())!.width / 960
  await page.mouse.click(feet.x, feet.y - 12 * scale)
  await page.clock.runFor(48)
  expect((await snapshotOf(page)).player.target).toBe(monster!.id)
})

// 掉落物放在石磚牆後面，玩家站在它上方兩格。
for (const [floor, mapId] of [['4F', 'vault'], ['3F 石磚區', 'crypt'], ['礦坑 3F', 'core'], ['礦坑 2F 石磚區', 'shaft'], ['聖殿 1F', 'temple'], ['聖殿 2F', 'sanctum'], ['聖殿 3F', 'altar'], ['深閘閥室 2F', 'cistern']] as const) {
  const at = behindWall(mapId), from = above(mapId, at, 2)
  test(`${floor}被石磚牆蓋住的掉落物畫剪影、牆不淡出，點得到撿得起來`, async ({ page }) => {
    await loadSave(page, wardenSave({ player: { mapId, ...from }, groundItems: [{ mapId, ...at, remainingMs: 600_000, loot: { kind: 'gold', amount: 7 } }] }))
    await expect.poll(async () => (await land(page)).veiledItems).toBe(1)
    const report = await land(page)
    expect(report.walls).toBeGreaterThan(0)
    expect(report.faded).toBe(0)
    const [item] = (await snapshotOf(page)).groundItems
    const point = (await page.evaluate(id => window.__ember!.clientPointOfGroundItem(id), item!.id))!
    await page.mouse.click(point.x, point.y - 8)
    await expect.poll(async () => (await snapshotOf(page)).inventory.gold).toBe(7)
  })
}

test('沒有剪影的樓層，蓋住角色的石牆照舊淡出', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'keep', ...behindWall('keep') } }))
  await expect.poll(async () => (await land(page)).faded).toBeGreaterThan(0)
  expect((await land(page)).walls).toBe(0)
})

test.describe('3F 交界', () => {
  test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })

  /** 把石磚地板整片換成洋紅：合成完的畫面上哪裡還看得到它，就是哪裡露出地板。 */
  async function markStoneFloor(page: Page) {
    await page.route('**/src/render/dungeon-terrain.ts*', async route => {
      const response = await route.fetch()
      const source = await response.text()
      expect(source).toContain('export function dungeonFloor(')
      await route.fulfill({ response, body: source.replace('export function dungeonFloor(', `export function dungeonFloor(ctx, map) {
  ctx.save(); ctx.transform(1, .5, -1, .5, 0, -16); ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, map.width * 32, map.height * 32); ctx.restore()
}
function unmarkedFloor(`) })
    })
  }

  for (const [label, mapId] of [['3F', 'crypt'], ['礦坑 2F', 'shaft']] as const) {
    const map = world.maps[mapId]!
    const sites = caveFloor(mapId).gates!.flatMap(gate => {
      const cells = gateCells(map, gate), posts = gatePosts(map, gate)
      // 站在緊鄰那根柱子的走道格，柱子周圍 6 格才都在畫面裡。
      return [{ post: posts[0]!, stand: cells[0]! }, { post: posts[1]!, stand: cells.at(-1)! }]
    })

    for (const { post, stand } of sites) {
      test(`${label} 門柱 (${post.x}, ${post.y}) 周圍 6 格內，石磚牆體的位置不露出地板`, async ({ page }) => {
        await markStoneFloor(page)
        await loadSave(page, wardenSave({ player: { mapId, ...stand } }))
        await page.waitForFunction(() => window.__ember!.land().rock?.pending === 0)
        const [origin, east] = await page.evaluate(({ mapId, x, y }) => [0, 1].map(step => {
          const api = window.__ember!
          return api.clientPointOf(api.worldPoint(mapId, { x: x + step, y }))
        }), { mapId, ...stand })
      const shot = (await page.screenshot()).toString('base64')
      // 螢幕上一格的半寬；半高是它的一半。
      const half = east!.x - origin!.x
      const pixels = await page.evaluate(async shot => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + shot
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(image, 0, 0)
        const { data } = ctx.getImageData(0, 0, image.width, image.height)
        const marked: [number, number][] = []
        // 底部面板與右上角小地圖不算。
        for (let y = 0; y < 880; y += 3) for (let x = 0; x < image.width; x += 3) {
          if (x > 1650 && y < 260) continue
          const i = (y * image.width + x) * 4, r = data[i]!, g = data[i + 1]!, b = data[i + 2]!
          // 亮度下限濾掉暗岩裡偏紫紅的雜點。
          if (r > g * 1.6 && b > g * 1.6 && r + b > 120) marked.push([x, y])
        }
        return marked
      }, shot)
      /** 螢幕上一點在高度 height（世界像素）的平面上是否落在柱子附近的實心格；緊貼可走格的格線不算。 */
      const solidAt = (px: number, py: number, height: number) => {
        const u = (px - origin!.x) / half, v = (py - origin!.y) / (half / 2)
        const x = stand.x + (u + v) / 2 + height / 32, y = stand.y + (v - u) / 2 + height / 32
        const around = [-.06, .06].flatMap(dx => [-.06, .06].map(dy => ({ x: Math.round(x + dx), y: Math.round(y + dy) })))
        return around.every(cell => !isWalkable(map, cell))
          && around.some(cell => Math.max(Math.abs(cell.x - post.x), Math.abs(cell.y - post.y)) <= 6)
      }
      // 腳下的地面是實心格，或前面該擋住這一點的牆頂（高 56）所在的格子是實心的。
      const bare = pixels.filter(([x, y]) => solidAt(x, y, 0) || solidAt(x, y, 56))
      expect(pixels.length, '走道地板要看得到，否則洋紅沒有畫上去').toBeGreaterThan(100)
      expect({ count: bare.length, first: bare.slice(0, 5) }).toEqual({ count: 0, first: [] })
      })
    }
  }
})

test('3F 的燈柱與火盆壓暗底座，燈罩和火焰維持原本亮度', async ({ page }) => {
  await page.goto('/')
  const report = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { gradedTexture, cryptGrade } = await load('/src/render/graded-texture.ts') as typeof import('../src/render/graded-texture')
    const result: Record<string, { lit: number[]; base: number }> = {}
    // 各量幾個發光處與一個石座，座標是相對圖寬、圖高的位置。
    for (const [name, lit, base] of [
      ['lamp', [[.4, .29], [.59, .44], [.4, .58]], [.5, .87]],
      ['watch-fire', [[.5, .12], [.5, .3]], [.5, .75]],
    ] as const) for (const dir of ['detail', 'illustrations']) {
      const image = new Image()
      image.src = `/${dir}/props/${name}.png`
      await image.decode()
      const canvas = document.createElement('canvas'), source = document.createElement('canvas')
      const scene = { textures: { exists: () => false, get: () => ({ getSourceImage: () => image }), createCanvas: (_: string, width: number, height: number) => {
        Object.assign(canvas, { width, height })
        return { getContext: () => canvas.getContext('2d'), refresh: () => {} }
      } } }
      gradedTexture(scene as never, 'props/' + name, cryptGrade)
      Object.assign(source, { width: image.width, height: image.height })
      source.getContext('2d')!.drawImage(image, 0, 0)
      /** 調色後和原圖的亮度比。 */
      const kept = ([x, y]: readonly [number, number]) => {
        const [now, was] = [canvas, source].map(each => {
          const [r, g, b] = each.getContext('2d')!.getImageData(Math.floor(x * image.width), Math.floor(y * image.height), 1, 1).data
          return .2126 * r! + .7152 * g! + .0722 * b!
        })
        return +(now! / was!).toFixed(2)
      }
      result[dir + '/' + name] = { lit: lit.map(kept), base: kept(base) }
    }
    return result
  })
  for (const { lit, base } of Object.values(report)) {
    expect(lit).toEqual(lit.map(() => 1))
    expect(base).toBeLessThan(.8)
  }
})
