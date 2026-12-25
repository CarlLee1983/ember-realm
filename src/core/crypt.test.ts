import { describe, expect, it } from 'vitest'
import { huntWorld } from '../data/hunts'
import { trainingZones } from '../data/zones'
import { world } from '../data/world'
import { isWalkable, portalAt, terrainAt, type GameMap, type Tile } from './map'
import { chebyshev } from './sight'
import { areas, halls, lanes, rooms } from './test-crypt'
import { aggressive, cellsOf, checkLair, clickStairs, crowding, gameAt, largeLandmarks, measureDeadEnd, reach, rect, sealed, steps, walkableIn } from './test-layout'
import { landing, packsOf, routeOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 地城 3F「沉鐘墓廊」的格局驗收。位置從地圖資料查；房間與走道沒有資料可查，用矩形、大廳中心與走道中段座標。
const crypt = world.maps.crypt!
const ups = crypt.portals.filter(portal => portal.to === 'foundry').map(portal => portal.at)
const downs = crypt.portals.filter(portal => portal.to === 'vault').map(portal => portal.at)
const arrival = landing('foundry', 'crypt')
const below = landing('vault', 'crypt')

const at = (x: number, y: number): Tile => ({ x, y })
const centreOf = (map: GameMap, name: string) => {
  const cells = areas[name]!
  const middle = at(cells.reduce((sum, c) => sum + c.x, 0) / cells.length, cells.reduce((sum, c) => sum + c.y, 0) / cells.length)
  return cells.filter(tile => isWalkable(map, tile))
    .sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y))[0]!
}

/** 前後段交界的兩條直走道：中段座標與走向。 */
const gates = [
  { name: '北側', middle: at(69, 9), along: at(1, 0) },
  { name: '西側', middle: at(8, 63), along: at(0, 1) },
]
const frontSide = (() => {
  const shut = gates.reduce((map, gate) => sealed(map, gate.middle), crypt)
  const reached = distancesFrom(shut, [arrival])
  return (tile: Tile) => reached.has(tile.x + ',' + tile.y)
})()

/** 死路的岔路口、末端與中段。 */
const deadEnds = [
  { junction: at(8, 28), middle: at(14, 23), tip: at(19, 19) },
  { junction: at(29, 27), middle: at(36, 22), tip: at(41, 18) },
  { junction: at(65, 59), middle: at(71, 67), tip: at(68, 73) },
  { junction: at(42, 68), middle: at(31, 61), tip: at(24, 64) },
  { junction: at(46, 85), middle: at(56, 91), tip: at(66, 91) },
  { junction: at(83, 23), middle: at(88, 16), tip: at(91, 12) },
]

describe('沉鐘墓廊的格局', () => {
  it('96×96，上樓口兩格寬在西北，下樓口是東南的 2×3 六格，北側都靠直牆', () => {
    expect([crypt.width, crypt.height]).toEqual([96, 96])
    expect(ups.map(up => [up.x - ups[0]!.x, up.y - ups[0]!.y])).toEqual([[0, 0], [1, 0]])
    const xs = [...new Set(downs.map(down => down.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(down => down.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(crypt.portals.filter(portal => portal.to === 'vault').every(portal => portal.stairsDown)).toBe(true)
    for (const tile of [...ups.map(up => at(up.x, up.y - 1)), ...xs.map(x => at(x, ys[0]! - 1))]) {
      expect(terrainAt(crypt, tile), tile.x + ',' + tile.y).toBe('building')
    }
    expect(Math.max(ups[0]!.x, ups[0]!.y)).toBeLessThan(48)
    expect(Math.min(downs[0]!.x, downs[0]!.y)).toBeGreaterThan(48)
    for (const tile of [arrival, below]) expect(isWalkable(crypt, tile) && !portalAt(crypt, tile)).toBe(true)
  })

  it('上樓口到下樓口 130 到 170 步', () => {
    for (const up of ups) for (const down of downs) {
      expect(steps(crypt, up, down)).toBeGreaterThanOrEqual(130)
      expect(steps(crypt, up, down)).toBeLessThanOrEqual(170)
    }
  })

  it.each(downs)('正式世界裡點 2×3 下樓口的 (%o) 走得下去', cell => {
    expect(clickStairs('crypt', crypt, arrival, cell)).toEqual({ result: { ok: true }, mapId: 'vault' })
  })

  it('前段與後段只由兩條交界走道相連', () => {
    const open = (skip: number) => gates.filter((_, i) => i !== skip).reduce((map, gate) => sealed(map, gate.middle), crypt)
    expect(() => routeOf(open(-1), arrival, downs[0]!)).toThrow()
    for (const index of [0, 1]) expect(() => routeOf(open(index), arrival, downs[0]!)).not.toThrow()
    for (const name of Object.keys(rooms)) expect(frontSide(centreOf(crypt, name)), name).toBe(true)
    for (const name of Object.keys(halls)) expect(frontSide(centreOf(crypt, name)), name).toBe(false)
  })

  it.each(gates)('$name交界走道寬 4、至少 4 格長的直段兩側是牆', ({ middle, along }) => {
    const across = at(along.y, along.x)
    for (let i = -2; i <= 3; i++) {
      const lane = [-2, -1, 0, 1, 2, 3].map(j => isWalkable(crypt, at(middle.x + along.x * i + across.x * j, middle.y + along.y * i + across.y * j)))
      expect(lane, String(i)).toEqual([false, true, true, true, true, false])
    }
  })

  // 每條走道截斷後下樓口與每間廳室都還到得了，表示每間廳室至少兩個出口。
  it.each(lanes.map(([from, to, x, y], index) => ({ index, from, to, middle: at(x, y) })))('截斷第 $index 條走道仍到得了下樓口與每間廳室', ({ from, to, middle }) => {
    const cut = sealed(crypt, middle)
    // 這一刀確實切斷了走道：兩端廳室要繞遠路。
    expect(steps(cut, centreOf(cut, from), centreOf(cut, to))).toBeGreaterThan(steps(crypt, centreOf(crypt, from), centreOf(crypt, to)) + 5)
    const reached = distancesFrom(cut, [arrival])
    for (const tile of downs) expect(reached.has(tile.x + ',' + tile.y)).toBe(true)
    for (const name of Object.keys(areas)) expect(areas[name]!.some(tile => reached.has(tile.x + ',' + tile.y)), name).toBe(true)
  })

  it.each(deadEnds)('死路末端 ($tip.x, $tip.y) 回岔路口不超過 10 秒', end => {
    const { cutOff, backMs } = measureDeadEnd(crypt, end)
    expect(cutOff).toBe(true)
    expect(backMs).toBeLessThanOrEqual(10_000)
  })

  it('下樓口大廳有佔 3×3 格的地標', () => {
    const blocks = largeLandmarks(crypt)
    expect(blocks).toHaveLength(1)
    expect(Math.min(...downs.map(down => chebyshev(down, blocks[0]!)))).toBeLessThanOrEqual(5)
  })
})

const spawns = huntWorld.maps.crypt!.monsterSpawns
const common = crypt.monsterSpawns
const frontKinds = ['salt-mummy', 'tallow-shade']
const rearKinds = ['anvil-back', 'chain-warden', 'kiln-ogre', 'riveter']
const count = (kind: string) => common.filter(spawn => spawn.kind === kind).length
const waxAt = () => spawnOf('crypt', 'hunt-wax-mask')

describe('沉鐘墓廊的怪物配置', () => {
  it('前段鹽封屍與獸脂燭魂 2、3 隻一組，後段四種單隻、最多成對，約 45 格一隻', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual([...rearKinds, 'hunt-wax-mask', ...frontKinds].sort())
    for (const pack of packsOf(common)) {
      if (pack.some(spawn => frontSide(spawn.at))) {
        expect(pack.every(spawn => frontKinds.includes(spawn.kind)), JSON.stringify(pack)).toBe(true)
        expect([2, 3]).toContain(pack.length)
      } else {
        expect(pack.every(spawn => rearKinds.includes(spawn.kind)), JSON.stringify(pack)).toBe(true)
        expect(pack.length, JSON.stringify(pack)).toBeLessThanOrEqual(2)
      }
    }
    // 後段以爐腹食人魔與鎖獄衛為主，射手與砧背獸少量。
    expect(count('riveter') + count('anvil-back')).toBeGreaterThan(0)
    expect(count('riveter') + count('anvil-back')).toBeLessThan((count('kiln-ogre') + count('chain-warden')) / 4)
    const walkableCount = walkableIn(crypt, rect(0, 0, 95, 95)).length
    expect(walkableCount / spawns.length).toBeGreaterThanOrEqual(40.5)
    expect(walkableCount / spawns.length).toBeLessThanOrEqual(49.5)
  })

  it('淺處怪離入口都比深處怪近', () => {
    const zone = trainingZones.find(zone => zone.id === 'dungeon')!
    const distance = distancesFrom(crypt, [arrival])
    const depths = (kinds: readonly string[]) => common.filter(spawn => kinds.includes(spawn.kind)).map(spawn => distance.get(spawn.at.x + ',' + spawn.at.y)!)
    expect(Math.min(...depths(zone.deep), distance.get(waxAt().x + ',' + waxAt().y)!)).toBeGreaterThan(Math.max(...depths(zone.shallow)))
  })

  it('怪群的視野加巡邏範圍互不牽連，也碰不到上下樓口的落腳點', () => {
    expect(packsOf(common).flatMap(pack => crowding(spawns, pack))).toEqual([])
    for (const spawn of spawns) for (const tile of [arrival, below]) {
      expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
    }
  })

  it('下樓口大廳沒有主動怪', () => {
    const [x, y, r] = halls.下樓口大廳!
    expect(spawns.filter(aggressive).filter(spawn => Math.hypot(spawn.at.x - x, spawn.at.y - y) <= r)).toEqual([])
    for (const spawn of spawns.filter(aggressive)) {
      for (const tile of areas.下樓口大廳!.filter(tile => isWalkable(crypt, tile))) expect(chebyshev(spawn.at, tile)).toBeGreaterThan(reach(spawn))
    }
  })

  it('蠟面獨佔後段一條死路末端，不在任一入口到出口的最短路上', () => {
    const wax = waxAt()
    expect(frontSide(wax)).toBe(false)
    const end = deadEnds.find(({ tip }) => chebyshev(tip, wax) <= 1)!
    expect(end).toBeDefined()
    // 從岔路口封住整條死路，裡面只有蠟面。
    const lair = checkLair(crypt, spawns, wax, end, 8, [arrival, below])
    expect(lair.lost).toEqual([expect.objectContaining({ at: wax })])
    expect(lair.touching).toEqual([])
    expect(lair.shortcuts).toEqual([])
  })

  it.each(['foundry', 'vault'])('剛從 %s 走進墓廊，在落腳點站一分鐘沒有怪追來', from => {
    const game = gameAt('crypt', landing(from, 'crypt'))
    for (let second = 0; second < 60; second++) {
      game.advance(1000)
      expect(game.drainEvents().filter(event => event.type === 'attack' && event.attacker.kind === 'monster')).toEqual([])
    }
    expect(game.snapshot().player).toMatchObject(landing(from, 'crypt'))
  })
})
