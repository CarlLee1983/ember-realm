import { describe, expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { isWalkable, portalAt, terrainAt, type MonsterSpawn, type Tile } from './map'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { aggressive, checkLair, crowding, gameAt, measureDeadEnd, reach, steps } from './test-layout'
import { gateTo, landing, packsOf, routeOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 熄火礦坑 1F 的格局驗收：寬 6 南北主路＋兩側環狀礦洞迷宮，西側中段設 2×3 下樓口往深井礦軌。
const floor = world.maps.mine!
const exits = (to: string) => floor.portals.filter(portal => portal.to === to).map(portal => portal.at)
const norths = exits('wastes').filter(at => at.y === 0)
const souths = exits('wastes').filter(at => at.y === 95)
const mineSouthLanding = world.maps.wastes!.portals.find(portal => portal.to === 'mine' && portal.arrival.y > 50)!.arrival
const mineSouthGate = souths[0]!
const downs = exits('shaft')
const tiles: readonly Tile[] = floor.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y }))).filter(tile => isWalkable(floor, tile))
const road = tiles.filter(tile => terrainAt(floor, tile) === 'road')
/** 主路寬 6：中間兩格道路，左右各兩格。 */
const mainRoad = tiles.filter(tile => road.some(other => chebyshev(other, tile) <= 2))

const key = ({ x, y }: Tile) => x + ',' + y
const spawns = huntWorld.maps.mine!.monsterSpawns
const behaviourOf = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.behaviour
const hostiles = spawns.filter(aggressive)
const packs = packsOf(floor.monsterSpawns)
const hallPacks = packs.filter(pack => aggressive(pack[0]!))
const stragglers = floor.monsterSpawns.filter(spawn => !aggressive(spawn))
const mineShallowKinds = ['brine-newt', 'canary-ghost', 'glare-bat', 'mine-worm', 'pit-weaver', 'quartz-mole']

/** 死路的岔路口、中段與末端。 */
const deadEnds = {
  mantis: { kind: 'hunt-glass-mantis', junction: { x: 26, y: 34 }, middle: { x: 30, y: 40 }, tip: { x: 30, y: 45 } },
  civet: { kind: 'hunt-shade-civet', junction: { x: 74, y: 14 }, middle: { x: 80, y: 9 }, tip: { x: 89, y: 6 } },
  archer: { kind: 'hunt-bone-archer', junction: { x: 65, y: 88 }, middle: { x: 71, y: 89 }, tip: { x: 89, y: 89 } },
}

describe('熄火礦坑 1F 的格局', () => {
  it('96×96，南北兩端各兩格並排的出口，下樓口是靠著直牆的 2×3 六格且標記 stairsDown', () => {
    expect([floor.width, floor.height]).toEqual([96, 96])
    expect(floor.entrance).toEqual(landing('wastes', 'mine'))
    for (const [cells, y] of [[norths, 0], [souths, 95]] as const) {
      expect(cells.map(at => [at.x - cells[0]!.x, at.y])).toEqual([[0, y], [1, y]])
    }
    const xs = [...new Set(downs.map(at => at.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(at => at.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(floor.portals.filter(portal => portal.to === 'shaft').every(portal => portal.stairsDown)).toBe(true)
    for (const x of [xs[0]! - 1, ...xs, xs[1]! + 1]) expect(terrainAt(floor, { x, y: ys[0]! - 1 }), String(x)).toBe('building')
    // 西側中段。
    expect(downs[0]!.x).toBeLessThan(48)
    expect(downs[0]!.y).toBeGreaterThan(24)
    expect(downs[0]!.y).toBeLessThan(72)
  })

  it('北口到南口約 90–110 步、北口到下樓口約 120–145 步', () => {
    const entry = landing('wastes', 'mine')
    const south = steps(floor, entry, mineSouthGate)
    const down = steps(floor, entry, landing('shaft', 'mine'))
    expect(south).toBeGreaterThanOrEqual(90)
    expect(south).toBeLessThanOrEqual(110)
    expect(down).toBeGreaterThanOrEqual(120)
    expect(down).toBeLessThanOrEqual(145)
  })

  it('沒有走不到的孤島', () => {
    expect(distancesFrom(floor, [floor.spawn]).size).toBe(tiles.length)
  })

  it('鏽蝕荒原兩端與深井礦軌的切換點都落在出口旁', () => {
    for (const [from, cells] of [['wastes', [...norths, ...souths]], ['shaft', downs]] as const) {
      for (const portal of world.maps[from]!.portals.filter(portal => portal.to === 'mine')) {
        expect(isWalkable(floor, portal.arrival) && !portalAt(floor, portal.arrival), from).toBe(true)
        expect(Math.min(...cells.map(at => chebyshev(at, portal.arrival))), from).toBe(1)
      }
    }
  })
})

describe('熄火礦坑 1F 的怪物與獵物配置', () => {
  it('6 種淺處怪齊備：8 個大廳主動怪群（各 5–6 隻），走道與主路邊為零星被動散怪', () => {
    expect([...new Set(floor.monsterSpawns.map(spawn => spawn.kind))].sort()).toEqual(mineShallowKinds)
    expect(hallPacks).toHaveLength(8)
    for (const pack of hallPacks) {
      expect(pack.every(aggressive)).toBe(true)
      expect(pack.length).toBeGreaterThanOrEqual(5)
      expect(pack.length).toBeLessThanOrEqual(6)
    }
    expect(stragglers.length).toBeGreaterThanOrEqual(22)
    for (const spawn of stragglers) {
      expect(behaviourOf(spawn)).toBe('passive')
      expect(packs.find(pack => pack.includes(spawn)), key(spawn.at)).toHaveLength(1)
    }
  })

  it('主動怪的視野加巡邏範圍碰不到主路、出口、落腳點與下樓口大廳', () => {
    expect(road.length).toBeGreaterThan(150)
    const landings = floor.portals.flatMap(portal => world.maps[portal.to]!.portals.filter(back => back.to === 'mine').map(back => back.arrival))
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
    const at = spawnOf('mine', kind)
    expect(chebyshev(at, tip)).toBeLessThanOrEqual(1)
    const dead = measureDeadEnd(floor, { junction, middle, tip })
    expect(dead.cutOff).toBe(true)
    expect(dead.backMs).toBeLessThanOrEqual(10_000)
    const mouthIdx = routeOf(floor, junction, tip).findIndex(tile => tile.x === middle.x && tile.y === middle.y)
    const lair = checkLair(floor, spawns, at, { junction, middle, tip }, mouthIdx, [landing('wastes', 'mine'), mineSouthLanding, landing('shaft', 'mine')])
    expect(lair.lost.map(spawn => spawn.at)).toEqual([at])
    expect(lair.touching).toEqual([])
    expect(lair.shortcuts).toEqual([])
  })

  it('三隻獵物都屬於淺處', () => {
    const zone = huntWorld.zones.find(zone => zone.id === 'dead-mine')!
    expect(zone.shallow).toEqual(expect.arrayContaining(['hunt-glass-mantis', 'hunt-shade-civet', 'hunt-bone-archer']))
  })
})

it.each([1, 2, 3, 4, 5, 6, 7, 8])('種子 %i：沿主路從北口走到南口、再走回北口，沒有怪轉為追擊', seed => {
  const entry = landing('wastes', 'mine')
  const turn = mineSouthLanding
  const game = gameAt('mine', entry, { random: mulberry32(seed), hitReactions: true, idlePatrol: true })
  game.advance((seed - 1) * 4000)
  for (const goal of [turn, entry]) {
    expect(game.dispatch({ type: 'move', to: goal })).toEqual({ ok: true })
    for (let elapsed = 0; elapsed < 60_000; elapsed += 250) {
      game.advance(250)
      const { monsters, player } = game.snapshot()
      expect(monsters.filter(monster => monster.mode === 'aggro')).toEqual([])
      if (player.x === goal.x && player.y === goal.y) break
    }
    expect(game.snapshot()).toMatchObject({ mapId: 'mine', player: goal })
  }
}, 30_000)
