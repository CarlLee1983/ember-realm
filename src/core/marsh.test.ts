import { describe, expect, it } from 'vitest'
import { atlasRegion } from '../atlas-region'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { isWalkable, portalAt, walkable, type Terrain, type Tile } from './map'
import { outdoorRegions, physicalMap, regionAt, toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { chebyshev } from './sight'
import { reachableAcrossSpaces, threats } from './test-roads'
import { distancesFrom, key } from './world-paths'
import type { World } from './world'

const world = withOverland(huntWorld)
const at = (mapId: string, tile: Tile) => toWorld(world, mapId, tile)
const source = huntWorld.maps.marsh!
const marsh = physicalMap(world, 'marsh')
const fixture = zoneFixture('warden', 'grey-marsh')

function arrive(mapId: string, tile: Tile, save: SaveData = fixture, seed = 1) {
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(seed),
    save: { ...save, player: { mapId, ...tile } },
  })
}

/** 被灰冠堡矩形蓋住的灰沼格（灰沼當地座標）。 */
const covered = Array.from({ length: source.width * source.height }, (_, i) => ({ x: i % source.width, y: Math.floor(i / source.width) }))
  .filter(tile => tile.x >= 182 - 150 && tile.y >= 120 - 66)

describe('灰沼在大陸上的位置', () => {
  it('左上角 (150,66)、80×64', () => {
    expect(outdoorRegions(world).find(r => r.id === 'marsh')).toMatchObject({ x: 150, y: 66, width: 80, height: 64 })
  })

  it('據點蓋過野外：重疊格歸灰冠堡，灰沼那邊不可走、沒有生成點與切換點，灰沼單區圖幅也不畫出灰冠堡', () => {
    expect(covered).toHaveLength(48 * 10)
    for (const tile of covered) {
      expect(isWalkable(source, tile)).toBe(false)
      expect(regionAt(world, 'marsh', at('marsh', tile))).toBe('keep')
      expect(portalAt(source, tile)).toBeUndefined()
      expect(isWalkable(atlasRegion(world, 'marsh'), tile)).toBe(false)
    }
    const keep = huntWorld.maps.keep!
    for (const [x, y] of [[13, 1], [24, 4]] as const) {
      expect(physicalMap(world, 'keep').terrain[120 + y]![182 + x]).toBe(keep.terrain[y]![x])
    }
    expect([...source.monsterSpawns, ...source.bossSpawns].filter(s => covered.some(t => key(t) === key(s.at)))).toEqual([])
  })

  const patched = (mapId: string, change: (map: World['maps'][string]) => World['maps'][string]): World =>
    ({ ...baseWorld, maps: { ...baseWorld.maps, [mapId]: change(baseWorld.maps[mapId]!) } })
  const open = (tile: Tile) => (map: World['maps'][string]) => {
    const terrain: Terrain[][] = map.terrain.map(row => [...row])
    terrain[tile.y]![tile.x] = 'mud'
    return { ...map, terrain }
  }
  const start = (world: World) => () => createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1),
  })

  it('世界檢查擋下重疊區裡可走的野外格、生成點與切換點', () => {
    expect(start(patched('marsh', open({ x: 40, y: 60 })))).toThrow('灰沼被灰冠堡蓋住的格子')
    expect(start(patched('marsh', map => ({ ...map, monsterSpawns: [...map.monsterSpawns, { kind: 'marsh-frog', at: { x: 40, y: 60 } }] }))))
      .toThrow('灰沼被灰冠堡蓋住的格子')
    expect(start(patched('marsh', map => ({ ...map, portals: [...map.portals, { at: { x: 40, y: 60 }, to: 'temple', arrival: baseWorld.maps.temple!.entrance! }] }))))
      .toThrow('灰沼被灰冠堡蓋住的格子')
  })

  it('世界檢查擋下兩張野外圖重疊', () => {
    const moved: World = { ...baseWorld, outdoors: { ...baseWorld.outdoors, canyon: { x: 150, y: 66 } } }
    expect(start(moved)).toThrow('重疊')
  })
})

/** 灰冠堡北門落腳點、西側小徑兩端落腳點（大陸座標）。 */
const gateSide = at('marsh', source.entrance!)
const trailSide = at('wastes', { x: 90, y: 1 })
const keepSpawn = physicalMap(world, 'keep').spawn

describe('灰沼的接口', () => {
  it('入口是灰冠堡北門側的落腳點', () => {
    expect(source.entrance).toEqual({ x: 45, y: 52 })
    expect(source.portals.filter(p => p.to === 'keep').map(p => p.arrival)).toEqual([{ x: 13, y: 1 }, { x: 14, y: 1 }])
  })

  it.each([
    ['北門', () => keepSpawn],
    ['西側小徑', () => trailSide],
  ] as const)('從%s走到灰沼深處再走回，不換場景', (_, from) => {
    const start = from()
    const target = at('marsh', { x: 45, y: 45 })
    const game = arrive(start === keepSpawn ? 'keep' : 'wastes', start === keepSpawn ? physicalMap(huntWorld, 'keep').spawn : { x: 90, y: 1 })
    for (const to of [target, start]) {
      expect(game.dispatch({ type: 'move', to })).toEqual({ ok: true })
      for (let t = 0; t < 120_000 && game.snapshot().player.destination; t += 200) game.advance(200)
      expect(game.snapshot().player).toMatchObject(to)
    }
    expect(game.drainEvents().filter(e => e.type === 'map-changed')).toEqual([])
  })

  it('西側小徑的兩端在灰沼與荒原成對相接', () => {
    expect(source.portals.filter(p => p.to === 'wastes')).toEqual([{ at: { x: 24, y: 63 }, to: 'wastes', arrival: { x: 90, y: 1 } }])
    expect(huntWorld.maps.wastes!.portals.filter(p => p.to === 'marsh')).toEqual([{ at: { x: 90, y: 0 }, to: 'marsh', arrival: { x: 24, y: 62 } }])
  })

  it('封住北門仍能由小徑走進灰沼，也走得出去', () => {
    const map = physicalMap(world, 'keep')
    const terrain = map.terrain.map(row => [...row])
    for (const x of [13, 14]) terrain[at('keep', { x, y: 0 }).y]![at('keep', { x, y: 0 }).x] = 'cliff'
    const reached = distancesFrom({ ...map, terrain }, [keepSpawn])
    expect(reached.has(key(gateSide))).toBe(true)
    expect(distancesFrom({ ...map, terrain }, [gateSide]).has(key(keepSpawn))).toBe(true)
    const direct = distancesFrom(map, [keepSpawn]).get(key(gateSide))!
    expect(reached.get(key(gateSide))!).toBeGreaterThan(direct)
  })

  it('往風鳴高地只開一處山口，兩圖在那裡成對相接', () => {
    const open = source.terrain.slice(0, 3).flatMap((row, y) => row.flatMap((kind, x) => (walkable[kind] ? [{ x, y }] : [])))
    expect(open).toEqual([{ x: 32, y: 0 }, { x: 32, y: 1 }, { x: 32, y: 2 }])
    expect(source.terrain[3]![32]).toBe('rubble')
    expect(source.portals.filter(p => p.to === 'highlands')).toEqual([{ at: { x: 32, y: 0 }, to: 'highlands', arrival: { x: 50, y: 64 } }])
    expect(huntWorld.maps.highlands!.portals.filter(p => p.to === 'marsh')).toEqual([{ at: { x: 50, y: 65 }, to: 'marsh', arrival: { x: 32, y: 1 } }])
  })

  it('在灰沼死亡回灰冠堡', () => {
    const low = zoneFixture('warden', 'near-field')
    const hydra = source.monsterSpawns.find(s => s.kind === 'bog-bone-beast')!
    const game = arrive('marsh', hydra.at, low)
    for (let t = 0; t < 60_000 && game.snapshot().mapId !== 'keep'; t += 200) game.advance(200)
    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId: 'marsh' }))
    expect(game.snapshot()).toMatchObject({ mapId: 'keep', player: keepSpawn, boundSettlement: 'ashen-keep' })
  })

  it('在灰沼用回城卷軸回灰冠堡', () => {
    const game = arrive('marsh', source.entrance!, { ...fixture, inventory: { ...fixture.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] } })
    expect(game.snapshot()).toMatchObject({ zone: { id: 'grey-marsh' }, boundSettlement: 'ashen-keep' })
    expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId: 'keep', player: keepSpawn })
  })

  it('從爐火鎮穿過場景切換點仍走得到焦風峽谷首領與熄燈聖殿', () => {
    const reached = reachableAcrossSpaces(world)
    for (const mapId of ['canyon', 'altar', 'marsh']) {
      const space = world.outdoors![mapId] ? 'overland' : mapId
      expect(reached.has(space + ':' + key(at(mapId, huntWorld.maps[mapId]!.bossSpawns[0]!.at))), mapId).toBe(true)
    }
  })
})

/** 山口兩側 12 格以內不放主動怪；高地那一側在 highlands.test.ts 驗。 */
const passMouth = [30, 31, 32, 33, 34].map(x => ({ x, y: 3 }))
const trailExits = [source.entrance!, { x: 46, y: 52 }, { x: 24, y: 62 }]

describe('灰沼的怪物配置', () => {
  const zone = huntWorld.zones.find(z => z.id === 'grey-marsh')!
  const spawns = source.monsterSpawns
  const boss = source.bossSpawns[0]!
  const distances = distancesFrom(source, [source.entrance!])
  const distance = (tile: Tile) => distances.get(key(tile))!
  const general = baseWorld.maps.marsh!.monsterSpawns

  it('密度、種類與溫馴比例和改版前相近', () => {
    const open = source.terrain.flat().filter(kind => walkable[kind]).length
    // 改版前：1315 格可走、22 個一般生成點，其中 2 個溫馴。
    const before = 22 / 1315
    expect(general.length / open).toBeGreaterThan(before * 0.9)
    expect(general.length / open).toBeLessThan(before * 1.1)
    expect(new Set(general.map(s => s.kind))).toEqual(new Set([...zone.shallow, ...zone.deep, ...zone.tame].filter(kind => !kind.startsWith('hunt-'))))
    const tame = general.filter(s => zone.tame.includes(s.kind)).length / general.length
    expect(tame).toBeGreaterThan(0.06)
    expect(tame).toBeLessThan(0.11)
  })

  it('首領沿用 id，比所有生成點離入口遠，淺處怪都比深處怪近，首領不擋山口的小徑', () => {
    expect(boss).toMatchObject({ id: 'marsh-boss', kind: 'bog-elder-toad' })
    expect(Math.max(...spawns.map(s => distance(s.at)))).toBeLessThan(distance(boss.at))
    const shallow = spawns.filter(s => zone.shallow.includes(s.kind)).map(s => distance(s.at))
    const deep = spawns.filter(s => zone.deep.includes(s.kind)).map(s => distance(s.at))
    expect(Math.max(...shallow)).toBeLessThan(Math.min(...deep))
    const trail = source.terrain.flatMap((row, y) => row.flatMap((kind, x) => (kind === 'rubble' ? [{ x, y }] : [])))
    expect(Math.min(...trail.map(tile => chebyshev(tile, boss.at)))).toBeGreaterThanOrEqual(5)
  })

  it('同圖生成點至少相隔 3 格', () => {
    const all = [...spawns, boss]
    expect(Math.min(...all.flatMap((a, i) => all.slice(i + 1).map(b => chebyshev(a.at, b.at))))).toBeGreaterThanOrEqual(3)
  })

  it('獵物沿用種類與重生計時 id，走得到、離小徑遠、彼此分開', () => {
    const hunted = spawns.filter(s => s.timerId !== undefined)
    // 改版前灰沼的獵物與計時 id。
    expect(hunted.map(s => s.timerId)).toEqual(['hunt-lotus-bear', 'hunt-tide-serpent', 'hunt-smoke-orchid', 'hunt-coral-stalker', 'hunt-bone-guard'])
    const trail = source.terrain.flatMap((row, y) => row.flatMap((kind, x) => (kind === 'rubble' ? [{ x, y }] : [])))
    for (const { at: tile } of hunted) {
      expect(distances.has(key(tile))).toBe(true)
      expect(Math.min(...trail.map(t => chebyshev(t, tile)))).toBeGreaterThanOrEqual(5)
    }
    const apart = hunted.flatMap((a, i) => hunted.slice(i + 1).map(b => chebyshev(a.at, b.at)))
    expect(Math.min(...apart)).toBeGreaterThanOrEqual(12)
  })

  it('北門、西側小徑兩端的落腳點都不被主動怪看到', () => {
    const tiles = [
      ...trailExits.map(tile => at('marsh', tile)), trailSide,
      ...[13, 14].map(x => at('keep', { x, y: 1 })),
    ]
    expect(threats(world, 'marsh', tiles)).toEqual([])
  })

  it('山口 12 格內沒有主動怪', () => {
    const near = spawns.filter(s => huntKinds[s.kind]!.behaviour === 'aggressive' && passMouth.some(p => chebyshev(p, s.at) <= 12))
    expect(near).toEqual([])
  })
})
