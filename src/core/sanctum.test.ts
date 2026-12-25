import { describe, expect, it } from 'vitest'
import { huntWorld } from '../data/hunts'
import { trainingZones } from '../data/zones'
import { world } from '../data/world'
import { isWalkable, portalAt, terrainAt, type Tile } from './map'
import { Pathfinder } from './pathfinding'
import { chebyshev } from './sight'
import { aggressive, checkLair, crowding, gameAt, largeLandmarks, measureDeadEnd, reach, rect, sealed, steps, walkableIn } from './test-layout'
import { gateTo, landing, packsOf, routeOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 熄燈聖殿 2F「暗燭迴廊」的格局驗收：東北上樓口 → 西南 2×3 下樓口，前後段由兩條寬 4 直走道相連。
const sanctum = world.maps.sanctum!
const ups = sanctum.portals.filter(portal => portal.to === 'temple').map(portal => portal.at)
const downs = sanctum.portals.filter(portal => portal.to === 'altar').map(portal => portal.at)
const arrival = landing('temple', 'sanctum')
const below = landing('altar', 'sanctum')
const at = (x: number, y: number): Tile => ({ x, y })

/** 前後段交界的兩條直走道。 */
const gates = [
  { name: '西北', middle: at(48, 29), along: at(1, 0) },
  { name: '東側', middle: at(79, 44), along: at(0, 1) },
]
const frontSide = (() => {
  const shut = gates.reduce((map, gate) => sealed(map, gate.middle), sanctum)
  const reached = distancesFrom(shut, [arrival])
  return (tile: Tile) => reached.has(tile.x + ',' + tile.y)
})()

const downHall = rect(6, 76, 17, 14)
const deadEnds = {
  marksman: { kind: 'hunt-ember-marksman', front: true, junction: at(60, 12), middle: at(53, 12), tip: at(44, 12) },
  tiger: { kind: 'hunt-saffron-tiger', front: false, junction: at(33, 24), middle: at(33, 18), tip: at(33, 10) },
  plume: { kind: 'hunt-sun-plume', front: false, junction: at(64, 87), middle: at(72, 87), tip: at(82, 87) },
}

describe('暗燭迴廊的格局', () => {
  it('96×96，上樓口兩格寬在東北，下樓口是西南的 2×3 六格，北側都靠直牆', () => {
    expect([sanctum.width, sanctum.height]).toEqual([96, 96])
    expect(sanctum.entrance).toEqual(arrival)
    expect(ups.map(up => [up.x - ups[0]!.x, up.y - ups[0]!.y])).toEqual([[0, 0], [1, 0]])
    const xs = [...new Set(downs.map(down => down.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(down => down.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(sanctum.portals.filter(portal => portal.to === 'altar').every(portal => portal.stairsDown)).toBe(true)
    for (const tile of [...ups.map(up => at(up.x, up.y - 1)), ...xs.map(x => at(x, ys[0]! - 1))]) {
      expect(terrainAt(sanctum, tile), tile.x + ',' + tile.y).toBe('building')
    }
    expect(ups[0]!.x).toBeGreaterThan(48)
    expect(ups[0]!.y).toBeLessThan(48)
    expect(downs[0]!.x).toBeLessThan(48)
    expect(downs[0]!.y).toBeGreaterThan(48)
    for (const tile of [arrival, below]) expect(isWalkable(sanctum, tile) && !portalAt(sanctum, tile)).toBe(true)
  })

  it('沒有走不到的孤島，上樓口到下樓口 130 到 160 步', () => {
    expect(distancesFrom(sanctum, [arrival]).size).toBe(walkableIn(sanctum, rect(0, 0, 96, 96)).length)
    const best = Math.min(...downs.map(down => steps(sanctum, ups[0]!, down)))
    expect(best).toBeGreaterThanOrEqual(130)
    expect(best).toBeLessThanOrEqual(160)
  })

  it('前段與後段只由兩條交界走道相連，只封一條仍到得了下樓口', () => {
    const open = (skip: number) => gates.filter((_, i) => i !== skip).reduce((map, gate) => sealed(map, gate.middle), sanctum)
    expect(() => routeOf(open(-1), arrival, downs[0]!)).toThrow()
    for (const index of [0, 1]) expect(() => routeOf(open(index), arrival, downs[0]!)).not.toThrow()
  })

  it.each(gates)('$name交界走道寬 4、直段兩側是牆', ({ middle, along }) => {
    const across = at(along.y, along.x)
    for (let i = -2; i <= 2; i++) {
      const lane = [-2, -1, 0, 1, 2, 3].map(j => isWalkable(sanctum, at(middle.x + along.x * i + across.x * j, middle.y + along.y * i + across.y * j)))
      expect(lane, String(i)).toEqual([false, true, true, true, true, false])
    }
  })

  it('下樓口大廳有佔 3×3 格的地標', () => {
    const blocks = largeLandmarks(sanctum)
    expect(blocks).toHaveLength(1)
    expect(Math.min(...downs.map(down => chebyshev(down, blocks[0]!)))).toBeLessThanOrEqual(5)
  })

  it('從殘燼聖壇走上來往 1F 返程時，不會踩回下樓口', () => {
    const path = new Pathfinder(sanctum, { avoidPortals: false }).findNearest(below, gateTo('sanctum', 'temple').at)
    expect(path.length).toBeGreaterThan(0)
    expect(path.filter(tile => portalAt(sanctum, tile)?.to === 'altar')).toEqual([])
  })
})

const spawns = huntWorld.maps.sanctum!.monsterSpawns
const common = sanctum.monsterSpawns
const frontKinds = ['choir-skull', 'marble-hound']
const rearKinds = ['bell-titan', 'eclipse-scribe', 'relic-thief', 'shroud-dancer']

describe('暗燭迴廊的怪物配置', () => {
  it('前段 2 種淺處、後段 4 種深處，所有深處（含獵物）離入口都比淺處（含赤羽神射）遠', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual([
      ...rearKinds, ...frontKinds, 'hunt-ember-marksman', 'hunt-saffron-tiger', 'hunt-sun-plume',
    ].sort())
    for (const spawn of common) {
      if (frontSide(spawn.at)) expect(frontKinds).toContain(spawn.kind)
      else expect(rearKinds).toContain(spawn.kind)
    }
    const zone = trainingZones.find(zone => zone.id === 'dim-temple')!
    const distance = distancesFrom(sanctum, [arrival])
    const distOf = (tile: Tile) => distance.get(tile.x + ',' + tile.y)!
    const marksman = spawnOf('sanctum', 'hunt-ember-marksman')
    const tiger = spawnOf('sanctum', 'hunt-saffron-tiger')
    const plume = spawnOf('sanctum', 'hunt-sun-plume')
    const shallowMax = Math.max(...common.filter(s => zone.shallow.includes(s.kind)).map(s => distOf(s.at)), distOf(marksman))
    const deepMin = Math.min(...common.filter(s => zone.deep.includes(s.kind)).map(s => distOf(s.at)), distOf(tiger), distOf(plume))
    expect(deepMin).toBeGreaterThan(shallowMax)
  })

  it('怪群互不牽連，也碰不到上下樓口落腳點與下樓口大廳', () => {
    expect(packsOf(common).flatMap(pack => crowding(spawns, pack))).toEqual([])
    for (const spawn of spawns) for (const tile of [arrival, below]) {
      expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
    }
    for (const spawn of spawns.filter(aggressive)) {
      for (const tile of walkableIn(sanctum, downHall)) expect(chebyshev(spawn.at, tile)).toBeGreaterThan(reach(spawn))
    }
  })

  it.each(Object.entries(deadEnds))('獵物死路 %s 獨佔且 10 秒內回岔路，不擋最短路', (_, { kind, front, junction, middle, tip }) => {
    const quarry = spawnOf('sanctum', kind)
    expect(frontSide(quarry)).toBe(front)
    expect(chebyshev(tip, quarry)).toBeLessThanOrEqual(1)
    const { cutOff, backMs } = measureDeadEnd(sanctum, { junction, middle, tip })
    expect(cutOff).toBe(true)
    expect(backMs).toBeLessThanOrEqual(10_000)
    const mouthIdx = routeOf(sanctum, junction, tip).findIndex(tile => tile.x === middle.x && tile.y === middle.y)
    const lair = checkLair(sanctum, spawns, quarry, { junction, middle, tip }, mouthIdx, [arrival, below])
    expect(lair.lost.map(spawn => spawn.at)).toEqual([quarry])
    expect(lair.touching).toEqual([])
    expect(lair.shortcuts).toEqual([])
  })

  it.each(['temple', 'altar'])('剛從 %s 走進暗燭迴廊，在落腳點站一分鐘沒有怪追來', from => {
    const game = gameAt('sanctum', landing(from, 'sanctum'))
    for (let second = 0; second < 60; second++) {
      game.advance(1000)
      expect(game.drainEvents().filter(event => event.type === 'attack' && event.attacker.kind === 'monster')).toEqual([])
    }
    expect(game.snapshot().player).toMatchObject(landing(from, 'sanctum'))
  })
})
