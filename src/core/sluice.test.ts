import { describe, expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { isWalkable, portalAt, terrainAt, type Tile } from './map'
import { Pathfinder } from './pathfinding'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { aggressive, gameAt, reach, steps } from './test-layout'
import { gateTo, landing, packsOf, routeOf } from './test-places'
import { distancesFrom } from './world-paths'

// 逆潮水道 1F 的格局驗收：80×80 開放水域＋寬 6 主堤道＋東西分流渠平台，東南石砌水閘屋嵌 2×3 下樓口往 2F 深閘閥室。
const floor = world.maps.sluice!
const exits = (to: string) => floor.portals.filter(portal => portal.to === to).map(portal => portal.at)
const norths = exits('dock')
const souths = exits('tower')
const downs = exits('cistern')
const tiles: readonly Tile[] = floor.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y }))).filter(tile => isWalkable(floor, tile))
const road = tiles.filter(tile => terrainAt(floor, tile) === 'road')
const mainDike = tiles.filter(tile => tile.x >= 37 && tile.x <= 42)
const key = ({ x, y }: Tile) => x + ',' + y
const spawns = huntWorld.maps.sluice!.monsterSpawns
const hostiles = spawns.filter(aggressive)
const packs = packsOf(floor.monsterSpawns)

describe('逆潮水道 1F 的格局', () => {
  it('80×80，南北雙欄出口，2×3 下樓口嵌於 4 格寬石砌水閘屋牆南側且標記 stairsDown', () => {
    expect([floor.width, floor.height]).toEqual([80, 80])
    expect(floor.entrance).toEqual(landing('dock', 'sluice'))
    expect(floor.bossSpawns).toEqual([])
    for (const [cells, y] of [[norths, 0], [souths, 79]] as const) {
      expect(cells.map(at => [at.x - cells[0]!.x, at.y])).toEqual([[0, y], [1, y]])
    }
    const xs = [...new Set(downs.map(at => at.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(at => at.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(floor.portals.filter(portal => portal.to === 'cistern').every(portal => portal.stairsDown)).toBe(true)
    for (const x of [xs[0]! - 1, ...xs, xs[1]! + 1]) {
      expect(terrainAt(floor, { x, y: ys[0]! - 1 }), String(x)).toBe('building')
    }
  })

  it('北口到南口約 78–100 步，沒有走不到的孤島', () => {
    const entry = landing('dock', 'sluice')
    const south = steps(floor, entry, gateTo('sluice', 'tower').at)
    expect(south).toBeGreaterThanOrEqual(78)
    expect(south).toBeLessThanOrEqual(100)
    expect(distancesFrom(floor, [floor.spawn]).size).toBe(tiles.length)
  })

  it('從深閘閥室走上來往南北門返程時，不會斜步踩回下樓口', () => {
    const finder = new Pathfinder(floor, { avoidPortals: false })
    for (const from of world.maps.cistern!.portals.filter(portal => portal.to === 'sluice').map(portal => portal.arrival)) {
      for (const exit of [...norths, ...souths]) {
        const path = finder.findNearest(from, exit)
        expect(path.length).toBeGreaterThan(0)
        expect(path.filter(tile => portalAt(floor, tile)?.to === 'cistern')).toEqual([])
      }
    }
  })

  it('船塢、回燈塔與深閘閥室的切換點落腳都落在出口旁且可走', () => {
    for (const [from, cells] of [['dock', norths], ['tower', souths], ['cistern', downs]] as const) {
      for (const portal of world.maps[from]!.portals.filter(portal => portal.to === 'sluice')) {
        expect(isWalkable(floor, portal.arrival) && !portalAt(floor, portal.arrival), from).toBe(true)
        expect(Math.min(...cells.map(at => chebyshev(at, portal.arrival))), from).toBe(1)
      }
    }
  })
})

describe('逆潮水道 1F 的怪物配置', () => {
  it('只放淺處 2 種怪（moss-lizard、whistle-conch），兩兩距離 >= 3', () => {
    expect([...new Set(floor.monsterSpawns.map(spawn => spawn.kind))].sort()).toEqual(['moss-lizard', 'whistle-conch'])
    expect(packs.length).toBeGreaterThan(6)
    for (let i = 0; i < spawns.length; i++) {
      for (let j = i + 1; j < spawns.length; j++) {
        expect(chebyshev(spawns[i]!.at, spawns[j]!.at)).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('主堤道全程避開主動怪視野，往 2F 下樓口最短路零驚動，全圖單格同時鎖定 <= 2', () => {
    expect(road.length).toBeGreaterThan(150)
    const landings = floor.portals.flatMap(portal => world.maps[portal.to]!.portals.filter(back => back.to === 'sluice').map(back => back.arrival))
    const downRoute = routeOf(floor, landing('dock', 'sluice'), landing('cistern', 'sluice'))
    for (const spawn of hostiles) {
      expect(Math.min(...mainDike.map(tile => chebyshev(tile, spawn.at))), key(spawn.at)).toBeGreaterThan(reach(spawn))
      expect(Math.min(...downRoute.map(tile => chebyshev(tile, spawn.at))), key(spawn.at)).toBeGreaterThan(reach(spawn))
      for (const tile of [...floor.portals.map(portal => portal.at), ...landings]) {
        expect(chebyshev(spawn.at, tile), key(spawn.at) + ' ' + key(tile)).toBeGreaterThan(5)
      }
    }
    let maxAggro = 0
    for (const tile of tiles) {
      const seen = hostiles.filter(spawn => chebyshev(tile, spawn.at) <= huntKinds[spawn.kind]!.sightRange).length
      if (seen > maxAggro) maxAggro = seen
    }
    expect(maxAggro).toBeLessThanOrEqual(2)
  })
})

it.each([1, 2, 3, 4])('種子 %i：沿主堤道從北口走到南口、再走回北口，沒有怪轉為追擊', seed => {
  const entry = landing('dock', 'sluice')
  const turn = landing('tower', 'sluice')
  const game = gameAt('sluice', entry, { random: mulberry32(seed), hitReactions: true, idlePatrol: true })
  for (const goal of [turn, entry]) {
    expect(game.dispatch({ type: 'move', to: goal })).toEqual({ ok: true })
    for (let elapsed = 0; elapsed < 60_000; elapsed += 250) {
      game.advance(250)
      expect(game.snapshot().monsters.filter(monster => monster.mode === 'aggro')).toEqual([])
      const { player } = game.snapshot()
      if (player.x === goal.x && player.y === goal.y) break
    }
    expect(game.snapshot()).toMatchObject({ mapId: 'sluice', player: goal })
  }
}, 30_000)
