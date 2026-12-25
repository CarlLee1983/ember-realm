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

// 熄火礦坑 2F「深井礦軌」的格局驗收：東北上樓口 → 西南 2×3 下樓口，前後段由兩條寬 4 直走道相連。
const shaft = world.maps.shaft!
const ups = shaft.portals.filter(portal => portal.to === 'mine').map(portal => portal.at)
const downs = shaft.portals.filter(portal => portal.to === 'core').map(portal => portal.at)
const arrival = landing('mine', 'shaft')
const below = landing('core', 'shaft')
const at = (x: number, y: number): Tile => ({ x, y })

/** 前後段交界的兩條直走道。 */
const gates = [
  { name: '西北', middle: at(30, 17), along: at(1, 0) },
  { name: '南側', middle: at(40, 45), along: at(0, 1) },
]
const frontSide = (() => {
  const shut = gates.reduce((map, gate) => sealed(map, gate.middle), shaft)
  const reached = distancesFrom(shut, [arrival])
  return (tile: Tile) => reached.has(tile.x + ',' + tile.y)
})()

const downHall = rect(6, 76, 17, 14)
const deadEnd = { junction: at(62, 6), middle: at(57, 4), tip: at(48, 4) }

describe('深井礦軌的格局', () => {
  it('96×96，上樓口兩格寬在東北，下樓口是西南的 2×3 六格，北側都靠直牆', () => {
    expect([shaft.width, shaft.height]).toEqual([96, 96])
    expect(shaft.entrance).toEqual(arrival)
    expect(ups.map(up => [up.x - ups[0]!.x, up.y - ups[0]!.y])).toEqual([[0, 0], [1, 0]])
    const xs = [...new Set(downs.map(down => down.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(down => down.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(shaft.portals.filter(portal => portal.to === 'core').every(portal => portal.stairsDown)).toBe(true)
    for (const tile of [...ups.map(up => at(up.x, up.y - 1)), ...xs.map(x => at(x, ys[0]! - 1))]) {
      expect(terrainAt(shaft, tile), tile.x + ',' + tile.y).toBe('building')
    }
    expect(ups[0]!.x).toBeGreaterThan(48)
    expect(ups[0]!.y).toBeLessThan(48)
    expect(downs[0]!.x).toBeLessThan(48)
    expect(downs[0]!.y).toBeGreaterThan(48)
    for (const tile of [arrival, below]) expect(isWalkable(shaft, tile) && !portalAt(shaft, tile)).toBe(true)
  })

  it('沒有走不到的孤島，上樓口到下樓口 130 到 160 步', () => {
    expect(distancesFrom(shaft, [arrival]).size).toBe(walkableIn(shaft, rect(0, 0, 96, 96)).length)
    const best = Math.min(...downs.map(down => steps(shaft, ups[0]!, down)))
    expect(best).toBeGreaterThanOrEqual(130)
    expect(best).toBeLessThanOrEqual(160)
  })

  it('前段與後段只由兩條交界走道相連，只封一條仍到得了下樓口', () => {
    const open = (skip: number) => gates.filter((_, i) => i !== skip).reduce((map, gate) => sealed(map, gate.middle), shaft)
    expect(() => routeOf(open(-1), arrival, downs[0]!)).toThrow()
    for (const index of [0, 1]) expect(() => routeOf(open(index), arrival, downs[0]!)).not.toThrow()
  })

  it.each(gates)('$name交界走道寬 4、直段兩側是牆', ({ middle, along }) => {
    const across = at(along.y, along.x)
    for (let i = -2; i <= 2; i++) {
      const lane = [-2, -1, 0, 1, 2, 3].map(j => isWalkable(shaft, at(middle.x + along.x * i + across.x * j, middle.y + along.y * i + across.y * j)))
      expect(lane, String(i)).toEqual([false, true, true, true, true, false])
    }
  })

  it('死路末端回岔路口不超過 10 秒', () => {
    const { cutOff, backMs } = measureDeadEnd(shaft, deadEnd)
    expect(cutOff).toBe(true)
    expect(backMs).toBeLessThanOrEqual(10_000)
  })

  it('下樓口大廳有佔 3×3 格的地標', () => {
    const blocks = largeLandmarks(shaft)
    expect(blocks).toHaveLength(1)
    expect(Math.min(...downs.map(down => chebyshev(down, blocks[0]!)))).toBeLessThanOrEqual(5)
  })

  it('從熔核監工層走上來往 1F 返程時，不會踩回下樓口', () => {
    const path = new Pathfinder(shaft, { avoidPortals: false }).findNearest(below, gateTo('shaft', 'mine').at)
    expect(path.length).toBeGreaterThan(0)
    expect(path.filter(tile => portalAt(shaft, tile)?.to === 'core')).toEqual([])
  })
})

const spawns = huntWorld.maps.shaft!.monsterSpawns
const common = shaft.monsterSpawns
const frontKinds = ['coal-centipede', 'ore-bloom', 'rail-haunt']
const rearKinds = ['blind-driller', 'pyrite-knight', 'shaft-mourner']
const giltAt = () => spawnOf('shaft', 'hunt-gilt-carapace')

describe('深井礦軌的怪物配置', () => {
  it('前段 3 種淺處、後段 3 種深處，淺處怪離入口都比深處怪近', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual([...rearKinds, 'hunt-gilt-carapace', ...frontKinds].sort())
    for (const spawn of common) {
      if (frontSide(spawn.at)) expect(frontKinds).toContain(spawn.kind)
      else expect(rearKinds).toContain(spawn.kind)
    }
    const zone = trainingZones.find(zone => zone.id === 'dead-mine')!
    const distance = distancesFrom(shaft, [arrival])
    const depths = (kinds: readonly string[]) => common.filter(spawn => kinds.includes(spawn.kind)).map(spawn => distance.get(spawn.at.x + ',' + spawn.at.y)!)
    expect(Math.min(...depths(zone.deep))).toBeGreaterThan(Math.max(...depths(zone.shallow), distance.get(giltAt().x + ',' + giltAt().y)!))
  })

  it('怪群互不牽連，也碰不到上下樓口落腳點與下樓口大廳', () => {
    expect(packsOf(common).flatMap(pack => crowding(spawns, pack))).toEqual([])
    for (const spawn of spawns) for (const tile of [arrival, below]) {
      expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
    }
    for (const spawn of spawns.filter(aggressive)) {
      for (const tile of walkableIn(shaft, downHall)) expect(chebyshev(spawn.at, tile)).toBeGreaterThan(reach(spawn))
    }
  })

  it('鎏螯獨佔前段死路末端，不擋最短路', () => {
    const gilt = giltAt()
    expect(frontSide(gilt)).toBe(true)
    expect(chebyshev(deadEnd.tip, gilt)).toBeLessThanOrEqual(1)
    const mouthIdx = routeOf(shaft, deadEnd.junction, deadEnd.tip).findIndex(tile => tile.x === deadEnd.middle.x && tile.y === deadEnd.middle.y)
    const lair = checkLair(shaft, spawns, gilt, deadEnd, mouthIdx, [arrival, below])
    expect(lair.lost.map(spawn => spawn.at)).toEqual([gilt])
    expect(lair.touching).toEqual([])
    expect(lair.shortcuts).toEqual([])
  })

  it.each(['mine', 'core'])('剛從 %s 走進深井礦軌，在落腳點站一分鐘沒有怪追來', from => {
    const game = gameAt('shaft', landing(from, 'shaft'))
    for (let second = 0; second < 60; second++) {
      game.advance(1000)
      expect(game.drainEvents().filter(event => event.type === 'attack' && event.attacker.kind === 'monster')).toEqual([])
    }
    expect(game.snapshot().player).toMatchObject(landing(from, 'shaft'))
  })
})
