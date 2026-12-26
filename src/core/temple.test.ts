import { describe, expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { isWalkable, portalAt, terrainAt, type MonsterSpawn, type Tile } from './map'
import { Pathfinder } from './pathfinding'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { aggressive, checkLair, crowding, gameAt, measureDeadEnd, reach, steps, walled } from './test-layout'
import { gateTo, landing, packsOf, routeOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 熄燈聖殿 1F 的格局驗收：寬 6 南北主路＋兩側六座非過路偏堂，南端水門玄關已封閉（純地監），西側深處設 2×3 下樓口往暗燭迴廊。
const floor = world.maps.temple!
const exits = (to: string) => floor.portals.filter(portal => portal.to === to).map(portal => portal.at)
const norths = exits('canyon')
const souths: readonly Tile[] = []
const southEnd: Tile = { x: 47, y: 94 }
const downs = exits('sanctum')
const tiles: readonly Tile[] = floor.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y }))).filter(tile => isWalkable(floor, tile))
const road = tiles.filter(tile => terrainAt(floor, tile) === 'road')
/** 主路寬 6：中間兩格道路，左右各兩格。 */
const mainRoad = tiles.filter(tile => road.some(other => chebyshev(other, tile) <= 2))

const key = ({ x, y }: Tile) => x + ',' + y
const spawns = huntWorld.maps.temple!.monsterSpawns
const behaviourOf = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.behaviour
const hostiles = spawns.filter(aggressive)
const packs = packsOf(floor.monsterSpawns)
const hallPacks = packs.filter(pack => aggressive(pack[0]!))
const stragglers = floor.monsterSpawns.filter(spawn => !aggressive(spawn))
const templeShallowKinds = ['ash-priest', 'lamp-golem', 'mirror-wisp', 'pearl-serpent', 'psalm-moth', 'wax-acolyte']

/** 死路的岔路口、中段與末端。 */
const deadEnds = {
  stupa: { kind: 'hunt-iron-stupa', junction: { x: 17, y: 11 }, middle: { x: 12, y: 11 }, tip: { x: 5, y: 11 } },
  horn: { kind: 'hunt-moon-horn', junction: { x: 77, y: 11 }, middle: { x: 82, y: 11 }, tip: { x: 89, y: 11 } },
  banyan: { kind: 'hunt-banyan-heart', junction: { x: 75, y: 57 }, middle: { x: 82, y: 57 }, tip: { x: 88, y: 57 } },
  mirror: { kind: 'hunt-mirror-moon', junction: { x: 77, y: 78 }, middle: { x: 82, y: 78 }, tip: { x: 89, y: 78 } },
}

describe('熄燈聖殿 1F 的格局', () => {
  it('96×96，北端兩格並排出口，南端最底列已封閉成實牆，下樓口是靠著直牆的 2×3 六格且標記 stairsDown', () => {
    expect([floor.width, floor.height]).toEqual([96, 96])
    expect(floor.entrance).toEqual(landing('canyon', 'temple'))
    expect(norths.map(at => [at.x - norths[0]!.x, at.y])).toEqual([[0, 0], [1, 0]])
    expect(exits('port')).toEqual([])
    expect(floor.terrain[95]!.every(kind => kind === 'building')).toBe(true)
    const xs = [...new Set(downs.map(at => at.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(at => at.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(floor.portals.filter(portal => portal.to === 'sanctum').every(portal => portal.stairsDown)).toBe(true)
    for (const x of [xs[0]! - 1, ...xs, xs[1]! + 1]) expect(terrainAt(floor, { x, y: ys[0]! - 1 }), String(x)).toBe('building')
    expect(downs[0]!.x).toBeLessThan(48)
    expect(downs[0]!.y).toBeGreaterThan(24)
    expect(downs[0]!.y).toBeLessThan(72)
  })

  it('北口到南端水門玄關約 90–110 步、北口到下樓口約 120–145 步', () => {
    const entry = landing('canyon', 'temple')
    const south = steps(floor, entry, southEnd)
    const down = steps(floor, entry, landing('sanctum', 'temple'))
    expect(south).toBeGreaterThanOrEqual(90)
    expect(south).toBeLessThanOrEqual(110)
    expect(down).toBeGreaterThanOrEqual(120)
    expect(down).toBeLessThanOrEqual(145)
  })

  it('沒有走不到的孤島，封閉南端水門玄關後主殿與下樓口仍完全連通', () => {
    expect(distancesFrom(floor, [floor.spawn]).size).toBe(tiles.length)
    const southSet = new Set(souths.map(key))
    const closed = walled(floor, tile => southSet.has(key(tile)))
    const closedWalkable = tiles.filter(tile => !southSet.has(key(tile)))
    expect(distancesFrom(closed, [floor.spawn]).size).toBe(closedWalkable.length)
    expect(steps(closed, floor.spawn, landing('sanctum', 'temple'))).toBe(steps(floor, floor.spawn, landing('sanctum', 'temple')))
  })

  it('從暗燭迴廊走上來往南北門返程時，不會踩回下樓口', () => {
    const finder = new Pathfinder(floor, { avoidPortals: false })
    for (const from of world.maps.sanctum!.portals.filter(portal => portal.to === 'temple').map(portal => portal.arrival)) {
      for (const exit of [...norths, ...souths]) {
        const path = finder.findNearest(from, exit)
        expect(path.length).toBeGreaterThan(0)
        expect(path.filter(tile => portalAt(floor, tile)?.to === 'sanctum')).toEqual([])
      }
    }
  })

  it('焦風峽谷與暗燭迴廊的切換點都落在出口旁', () => {
    for (const [from, cells] of [['canyon', norths], ['sanctum', downs]] as const) {
      for (const portal of world.maps[from]!.portals.filter(portal => portal.to === 'temple')) {
        expect(isWalkable(floor, portal.arrival) && !portalAt(floor, portal.arrival), from).toBe(true)
        expect(Math.min(...cells.map(at => chebyshev(at, portal.arrival))), from).toBe(1)
      }
    }
  })
})

describe('熄燈聖殿 1F 的怪物與獵物配置', () => {
  it('6 種淺處怪齊備：6 個非過路偏堂主動怪群（各 3 隻，含 dead-wick 兩隻掉落怪共 18 隻），過路偏堂與走道為零星被動散怪', () => {
    expect([...new Set(floor.monsterSpawns.map(spawn => spawn.kind))].sort()).toEqual(templeShallowKinds)
    expect(hallPacks).toHaveLength(6)
    for (const pack of hallPacks) {
      expect(pack.every(aggressive)).toBe(true)
      expect(pack).toHaveLength(3)
    }
    expect(floor.monsterSpawns.filter(spawn => spawn.kind === 'lamp-golem' || spawn.kind === 'ash-priest')).toHaveLength(18)
    expect(stragglers.length).toBeGreaterThanOrEqual(22)
    for (const spawn of stragglers) {
      expect(behaviourOf(spawn)).toBe('passive')
      expect(packs.find(pack => pack.includes(spawn)), key(spawn.at)).toHaveLength(1)
    }
  })

  it('北口往 2F 下樓口的最短路不進入任何主動怪視野，且全圖任一可走格同時最多被 3 隻主動怪看到', () => {
    const route = routeOf(floor, landing('canyon', 'temple'), landing('sanctum', 'temple'))
    for (const spawn of hostiles) {
      const sight = huntKinds[spawn.kind]!.sightRange
      expect(Math.min(...route.map(tile => chebyshev(tile, spawn.at))), key(spawn.at)).toBeGreaterThan(sight)
    }
    let maxAggro = 0
    for (const tile of tiles) {
      const seen = hostiles.filter(spawn => chebyshev(tile, spawn.at) <= huntKinds[spawn.kind]!.sightRange).length
      if (seen > maxAggro) maxAggro = seen
    }
    expect(maxAggro).toBeLessThanOrEqual(3)
  })

  it('主動怪的視野加巡邏範圍碰不到主路、出口、落腳點與下樓口大廳', () => {
    expect(road.length).toBeGreaterThan(150)
    const landings = floor.portals.flatMap(portal => world.maps[portal.to]!.portals.filter(back => back.to === 'temple').map(back => back.arrival))
    for (const spawn of hostiles) {
      expect(Math.min(...mainRoad.map(tile => chebyshev(tile, spawn.at))), key(spawn.at)).toBeGreaterThan(reach(spawn))
      for (const tile of [...floor.portals.map(portal => portal.at), ...landings]) {
        expect(chebyshev(spawn.at, tile), key(spawn.at) + ' ' + key(tile)).toBeGreaterThan(reach(spawn))
      }
      expect(Math.min(...downs.map(at => chebyshev(at, spawn.at))), key(spawn.at)).toBeGreaterThan(5)
    }
  })

  it('每一群的視野加巡邏範圍碰不到另一群，也碰不到零星散怪與獵物', () => {
    expect(hallPacks.flatMap(pack => crowding(spawns, pack))).toEqual([])
  })

  it.each(Object.entries(deadEnds))('獵物死路 %s 獨佔且 10 秒內回得到岔路，不擋最短路', (_, { kind, junction, middle, tip }) => {
    const at = spawnOf('temple', kind)
    expect(chebyshev(at, tip)).toBeLessThanOrEqual(1)
    const dead = measureDeadEnd(floor, { junction, middle, tip })
    expect(dead.cutOff).toBe(true)
    expect(dead.backMs).toBeLessThanOrEqual(10_000)
    const mouthIdx = routeOf(floor, junction, tip).findIndex(tile => tile.x === middle.x && tile.y === middle.y)
    const lair = checkLair(floor, spawns, at, { junction, middle, tip }, mouthIdx, [landing('canyon', 'temple'), southEnd, landing('sanctum', 'temple')])
    expect(lair.lost.map(spawn => spawn.at)).toEqual([at])
    expect(lair.touching).toEqual([])
    expect(lair.shortcuts).toEqual([])
  })

  it('四隻獵物都屬於淺處', () => {
    const zone = huntWorld.zones.find(zone => zone.id === 'dim-temple')!
    expect(zone.shallow).toEqual(expect.arrayContaining(['hunt-iron-stupa', 'hunt-moon-horn', 'hunt-banyan-heart', 'hunt-mirror-moon']))
  })
})

it.each([1, 2, 3, 4, 5, 6, 7, 8])('種子 %i：沿主路從北口走到南門、再走回北口，沒有怪轉為追擊', seed => {
  const entry = landing('canyon', 'temple')
  const turn = southEnd
  const game = gameAt('temple', entry, { random: mulberry32(seed), hitReactions: true, idlePatrol: true })
  game.advance((seed - 1) * 4000)
  for (const goal of [turn, entry]) {
    expect(game.dispatch({ type: 'move', to: goal })).toEqual({ ok: true })
    for (let elapsed = 0; elapsed < 60_000; elapsed += 250) {
      game.advance(250)
      const { monsters, player } = game.snapshot()
      expect(monsters.filter(monster => monster.mode === 'aggro')).toEqual([])
      if (player.x === goal.x && player.y === goal.y) break
    }
    expect(game.snapshot()).toMatchObject({ mapId: 'temple', player: goal })
  }
}, 30_000)
