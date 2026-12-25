import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { isWalkable, overlaps, portalAt, walkable, type Tile } from './map'
import { outdoorRegions, physicalMap, toWorld, withOverland } from './overland'
import { Pathfinder } from './pathfinding'
import { mulberry32 } from './random'
import { reachableAcrossSpaces, roadRoute, roadTiles, threats, walkRoute } from './test-roads'
import { distancesFrom, key } from './world-paths'

const world = withOverland(huntWorld)
const wastes = physicalMap(world, 'wastes')
const ferrySpawn = physicalMap(world, 'ferry').spawn
const keepSpawn = physicalMap(world, 'keep').spawn
const at = (mapId: string, tile: Tile) => toWorld(world, mapId, tile)

/** 切換點在 mapId、通往 to 的落腳點（大陸座標）。 */
const landings = (mapId: string, to: string) => huntWorld.maps[mapId]!.portals.filter(p => p.to === to).map(p => at(to, p.arrival))

describe('大陸格局', () => {
  it('餘燼渡、荒原東塊與灰冠堡在大陸上的最終位置，除了據點蓋過野外之外各圖互不重疊', () => {
    const regions = outdoorRegions(world)
    const place = (id: string) => regions.find(r => r.id === id)
    // 票 17 介面決定 1
    expect(place('ferry')).toMatchObject({ x: 84, y: 106, width: 44, height: 24 })
    expect(place('wastes')).toMatchObject({ x: 84, y: 130, width: 98, height: 50 })
    expect(place('keep')).toMatchObject({ x: 182, y: 120, width: 48, height: 26 })
    const overlapping = regions.flatMap((a, i) => regions.slice(i + 1)
      .filter(b => overlaps(a, b) && !world.maps[a.id]!.settlement === !world.maps[b.id]!.settlement)
      .map(b => a.id + '/' + b.id))
    expect(overlapping).toEqual([])
  })

  it('餘燼渡到灰冠堡是白模的 121 步上下，以每步 240 毫秒走 20 到 40 秒', () => {
    const route = new Pathfinder(wastes).findNearest(ferrySpawn, keepSpawn)
    expect(route.at(-1)).toEqual(keepSpawn)
    // spec「路線」表：白模 121 步，上下各留 5%。
    expect(route.length).toBeGreaterThanOrEqual(115)
    expect(route.length).toBeLessThanOrEqual(127)
    expect(route.length * 240).toBeGreaterThanOrEqual(20_000)
    expect(route.length * 240).toBeLessThanOrEqual(40_000)
  })

  it('灰冠堡西門接荒原東緣；北牆不再通往荒原，北門洞保留但不換圖', () => {
    const keep = huntWorld.maps.keep!
    expect(keep.portals.filter(p => p.to === 'wastes').map(p => p.at)).toEqual([{ x: 0, y: 11 }, { x: 0, y: 12 }])
    expect(keep.portals.filter(p => p.to === 'mine')).toEqual([])
    for (const x of [16, 17]) expect(isWalkable(keep, { x, y: 0 })).toBe(false)
    for (const x of [13, 14]) expect(isWalkable(keep, { x, y: 0 })).toBe(true)
  })

  it('山脊只有官道隘口能走過去；封住隘口後只剩熄火礦坑能過山脊', () => {
    // 山脊中線在荒原的當地第 65 行。
    const ridge = 65
    const column = Array.from({ length: wastes.height }, (_, y) => y)
      .filter(y => y < 50)
      .map(y => at('wastes', { x: ridge, y }))
      .filter(tile => isWalkable(wastes, tile))
    expect(column.length).toBeGreaterThan(0)
    expect(column.every((tile, i) => i === 0 || tile.y === column[i - 1]!.y + 1)).toBe(true)
    expect(column.some(tile => wastes.terrain[tile.y]![tile.x] === 'road')).toBe(true)

    const terrain = wastes.terrain.map(row => [...row])
    for (const { x, y } of column) terrain[y]![x] = 'cliff'
    // 東側小徑經高地與灰沼也能到灰冠堡，山口一併封住才只剩礦坑。
    const pass = at('marsh', { x: 32, y: 1 })
    terrain[pass.y]![pass.x] = 'cliff'
    const sealed = { ...wastes, terrain }
    const fromFerry = distancesFrom(sealed, [ferrySpawn])
    const fromKeep = distancesFrom(sealed, [keepSpawn])
    expect(fromFerry.has(key(keepSpawn))).toBe(false)
    const mouths = (from: ReadonlyMap<string, number>) => huntWorld.maps.wastes!.portals
      .filter(p => p.to === 'mine' && from.has(key(at('wastes', p.at)))).map(p => p.arrival)
    // 礦坑北口接荒原南側（山脊西）、南口接山脊東側。
    expect(mouths(fromFerry)).toEqual([{ x: 11, y: 1 }, { x: 12, y: 1 }])
    expect(mouths(fromKeep)).toEqual([{ x: 11, y: 50 }, { x: 12, y: 50 }])
  })

  it('從爐火鎮穿過場景切換點仍走得到每一個練功區', () => {
    const reached = reachableAcrossSpaces(world)
    const missing = world.zones.filter(zone => !zone.maps.some(({ mapId }) =>
      world.maps[mapId]!.bossSpawns.some(boss => reached.has((world.outdoors![mapId] ? 'overland' : mapId) + ':' + key(at(mapId, boss.at))))))
    expect(missing.map(zone => zone.id)).toEqual([])
  })
})

describe('官道與落腳點安全', () => {
  it('荒原的官道兩側主動怪離路面至少「視野加 4 格」（最多要求 12 格），或隔著擋視線的地形', () => {
    const road = roadTiles(world, 'wastes')
    expect(road.length).toBeGreaterThan(150)
    expect(threats(world, 'wastes', road)).toEqual([])
  })

  it('城門與礦坑兩端的落腳點都不被主動怪看到', () => {
    const tiles = [...landings('ferry', 'wastes'), ...landings('keep', 'wastes'), ...landings('mine', 'wastes'), ...landings('wastes', 'ferry'), ...landings('wastes', 'keep')]
    expect(tiles).toHaveLength(12)
    expect(threats(world, 'wastes', tiles)).toEqual([])
  })

  const fixture = zoneFixture('warden', 'rust-waste')
  it.each([1, 2, 3, 4, 5])('種子 %i：沿官道從餘燼渡走到灰冠堡，沒有主動怪鎖定或出手', seed => {
    const game = createGame({
      ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(seed),
      save: { ...fixture, player: { mapId: 'ferry', x: 11, y: 3 } },
    })
    const route = roadRoute(wastes, ferrySpawn, keepSpawn)
    expect(walkRoute(game, route, seed * 700)).toEqual([])
    expect(game.snapshot()).toMatchObject({ mapId: 'keep' })
    expect(game.drainEvents().filter(e => e.type === 'attack' && e.attacker.kind === 'monster')).toEqual([])
  })
})

describe('荒原的怪物配置', () => {
  const map = baseWorld.maps.wastes!
  const zone = huntWorld.zones.find(z => z.id === 'rust-waste')!
  const spawns = huntWorld.maps.wastes!.monsterSpawns
  const boss = huntWorld.maps.wastes!.bossSpawns[0]!
  const distances = distancesFrom(huntWorld.maps.wastes!, [huntWorld.maps.wastes!.entrance!])
  const distance = (tile: Tile) => distances.get(key(tile))!

  it('密度、種類與溫馴比例和改版前相近', () => {
    const open = map.terrain.flat().filter(kind => walkable[kind]).length
    // 改版前：1378 格可走（不含接道列）、25 個一般生成點，其中 2 個溫馴。
    const before = 25 / 1378
    expect(map.monsterSpawns.length / open).toBeGreaterThan(before * 0.9)
    expect(map.monsterSpawns.length / open).toBeLessThan(before * 1.1)
    expect(new Set(map.monsterSpawns.map(s => s.kind))).toEqual(new Set([...zone.shallow, ...zone.deep, ...zone.tame].filter(kind => !kind.startsWith('hunt-'))))
    const tame = map.monsterSpawns.filter(s => zone.tame.includes(s.kind)).length / map.monsterSpawns.length
    expect(tame).toBeGreaterThan(0.06)
    expect(tame).toBeLessThan(0.11)
  })

  it('首領離入口比所有生成點都遠，淺處怪都比深處怪近', () => {
    expect(boss).toMatchObject({ id: 'wastes-boss', kind: 'rust-crown-lord' })
    expect(Math.max(...spawns.map(s => distance(s.at)))).toBeLessThan(distance(boss.at))
    const shallow = spawns.filter(s => zone.shallow.includes(s.kind)).map(s => distance(s.at))
    const deep = spawns.filter(s => zone.deep.includes(s.kind)).map(s => distance(s.at))
    expect(Math.max(...shallow)).toBeLessThan(Math.min(...deep))
  })

  it('獵物沿用種類與重生計時 id，走得到、不在官道上、彼此分開', () => {
    const hunted = spawns.filter(s => s.timerId !== undefined)
    // 改版前荒原的獵物與計時 id。
    expect(hunted.map(s => s.timerId)).toEqual(['hunt-scorch-fang', 'hunt-cinder-crow', 'hunt-moss-tapir', 'hunt-kite-rider', 'hunt-gray-werewolf'])
    const road = roadTiles(world, 'wastes')
    for (const { at: tile } of hunted) {
      expect(distances.has(key(tile))).toBe(true)
      const here = at('wastes', tile)
      expect(Math.min(...road.map(r => Math.max(Math.abs(r.x - here.x), Math.abs(r.y - here.y))))).toBeGreaterThanOrEqual(5)
    }
    const apart = hunted.flatMap((a, i) => hunted.slice(i + 1).map(b => Math.max(Math.abs(a.at.x - b.at.x), Math.abs(a.at.y - b.at.y))))
    expect(Math.min(...apart)).toBeGreaterThanOrEqual(12)
  })

  it('西緣官道與南環接往荒原西岸、接縫兩側通行一致，入口是餘燼渡南門外', () => {
    expect(map.entrance).toEqual({ x: 11, y: 1 })
    const west = huntWorld.maps['wastes-west']!
    const seam = map.terrain.map((_, y) => isWalkable(map, { x: 0, y }))
    expect(seam).toEqual(seam.map((_, y) => isWalkable(west, { x: west.width - 1, y: at('wastes', { x: 0, y }).y - at('wastes-west', { x: 0, y: 0 }).y })))
    expect(map.terrain.flatMap((row, y) => row[0] === 'road' ? [y] : [])).toEqual([11, 12, 13])
    expect(huntWorld.maps.wastes!.portals.filter(p => p.to === 'wastes-west').map(p => p.at)).toEqual([{ x: 0, y: 12 }, { x: 0, y: 13 }, { x: 0, y: 25 }])
    expect(portalAt(huntWorld.maps.wastes!, map.entrance!)).toBeUndefined()
  })
})
