import { describe, expect, it } from 'vitest'
import { fieldLandmarks } from '../data/field-map'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { isWalkable, walkable, type Terrain, type Tile } from './map'
import { outdoorRegions, physicalMap, toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { reachableAcrossSpaces, roadRoute, roadTiles, threats, walkRoute } from './test-roads'
import { routeOf } from './test-places'
import { distancesFrom, key } from './world-paths'
import type { World } from './world'

const world = withOverland(huntWorld)
const at = (mapId: string, tile: Tile) => toWorld(world, mapId, tile)
const source = huntWorld.maps.field!
const general = baseWorld.maps.field!.monsterSpawns
const land = physicalMap(world, 'town')
const townSpawn = land.spawn
const ferrySpawn = physicalMap(world, 'ferry').spawn

/** 從城門與地城兩口走進野外（以及走出野外到鄰區）的落腳格。 */
const landings = ['town', 'dungeon', 'ferry'].flatMap(from =>
  huntWorld.maps[from]!.portals.filter(p => p.to === 'field').map(p => at('field', p.arrival)))
    .concat(source.portals.filter(p => p.to === 'town' || p.to === 'ferry').map(p => at(p.to, p.arrival)))

function arrive(tile: Tile, seed = 1, scene: World = world) {
  const save = zoneFixture('warden', 'near-field')
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world: scene, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(seed),
    idlePatrol: true, hitReactions: true, save: { ...save, player: { mapId: 'town', ...tile } },
  })
}

describe('野外在大陸上的位置', () => {
  it('爐火鎮 (90,4)、野外 (60,24) 72×82、餘燼渡 (84,106)', () => {
    const regions = outdoorRegions(world)
    expect(regions.find(r => r.id === 'town')).toMatchObject({ x: 90, y: 4 })
    expect(regions.find(r => r.id === 'field')).toMatchObject({ x: 60, y: 24, width: 72, height: 82 })
    expect(regions.find(r => r.id === 'ferry')).toMatchObject({ x: 84, y: 106 })
  })

  it('爐火鎮出生點到餘燼渡出生點約 96 步，走起來 20 到 40 秒', () => {
    const steps = routeOf(land, townSpawn, ferrySpawn).length - 1
    expect(steps).toBeGreaterThanOrEqual(91)
    expect(steps).toBeLessThanOrEqual(101)
    const game = arrive(physicalMap(huntWorld, 'town').spawn)
    expect(game.dispatch({ type: 'move', to: ferrySpawn })).toEqual({ ok: true })
    let elapsed = 0
    while (game.snapshot().player.destination && elapsed < 60_000) {
      game.advance(100)
      elapsed += 100
    }
    expect(game.snapshot()).toMatchObject({ mapId: 'ferry', player: ferrySpawn })
    expect(elapsed).toBeGreaterThanOrEqual(20_000)
    expect(elapsed).toBeLessThanOrEqual(40_000)
  })

  it.each([1, 2, 3, 4])('種子 %i：沿官道從爐火鎮走到餘燼渡，沒有怪轉為追擊', seed => {
    const route = roadRoute(land, at('town', { x: 11, y: 17 }), at('ferry', { x: 11, y: 3 }))
    const game = arrive({ x: 11, y: 17 }, seed)
    expect(walkRoute(game, route, seed * 500)).toEqual([])
    expect(game.snapshot()).toMatchObject({ mapId: 'ferry' })
  }, 60_000)

  it('官道路面、城門與地城兩端的落腳點都不被主動怪看到', () => {
    expect(roadTiles(world, 'field').length).toBeGreaterThan(100)
    expect(threats(world, 'field', [...roadTiles(world, 'field'), ...landings])).toEqual([])
  })

  /** 整列換成山壁，把野外切成南北兩半。 */
  const barrier = 65
  const sealedField = (dropMouths: boolean): World => {
    const field = huntWorld.maps.field!
    const terrain: Terrain[][] = field.terrain.map((row, y) => y === barrier ? row.map(() => 'cliff' as const) : [...row])
    const portals = dropMouths ? field.portals.filter(p => p.to !== 'dungeon') : field.portals
    // 爐火鎮另有經高地與灰沼的東側小徑，一併封住山口才看得出南北只靠官道與地城。
    const marsh = huntWorld.maps.marsh!
    const pass: Terrain[][] = marsh.terrain.map((row, y) => (y < 3 ? row.map(() => 'cliff' as const) : [...row]))
    return withOverland({ ...huntWorld, maps: { ...huntWorld.maps, field: { ...field, terrain, portals }, marsh: { ...marsh, terrain: pass } } })
  }

  it('官道被截斷時，仍能由地城北口穿過 1F 到南口，出到餘燼渡北門外', () => {
    const goal = 'overland:' + key(ferrySpawn)
    expect(reachableAcrossSpaces(sealedField(false)).has(goal)).toBe(true)
    expect(reachableAcrossSpaces(sealedField(true)).has(goal)).toBe(false)
  })

  it('從爐火鎮仍走得到每一區', () => {
    const reached = reachableAcrossSpaces(world)
    for (const [mapId, map] of Object.entries(huntWorld.maps)) {
      const space = world.outdoors![mapId] ? 'overland' : mapId
      expect(reached.has(space + ':' + key(at(mapId, map.entrance ?? map.spawn))), mapId).toBe(true)
    }
  })

  it('河道東側沒有可走的野外格，只能從餘燼渡的橋過河', () => {
    // 映月池在北邊、不是河；河從第 43 列往南。
    for (let y = 43; y < source.height; y++) {
      const bank = source.terrain[y]!.indexOf('water')
      expect(bank, String(y)).toBeGreaterThanOrEqual(0)
      expect(source.terrain[y]!.slice(bank).some(kind => walkable[kind]), String(y)).toBe(false)
    }
  })

  it('三個地標的目的格走得到', () => {
    const reached = distancesFrom(source, [source.entrance!])
    expect(fieldLandmarks.map(l => l.label)).toEqual(['林間獵營', '深野舊哨塔', '東岸映月池'])
    for (const { label, at: tile } of fieldLandmarks) expect(reached.has(key(tile)), label).toBe(true)
  })
})

describe('野外的怪物配置', () => {
  const zones = huntWorld.zones.filter(z => z.id === 'near-field' || z.id === 'deep-field')
  const spawns = source.monsterSpawns
  const distances = distancesFrom(source, [source.entrance!])
  const distance = (tile: Tile) => distances.get(key(tile))!
  const within = (rect: { x: number; y: number; width: number; height: number }, { x, y }: Tile) =>
    x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
  const zoneRect = (id: string) => huntWorld.zones.find(z => z.id === id)!.maps.find(m => m.mapId === 'field')!.rect!

  it.each([
    // 改版前（扣掉接道列）：可走格與一般生成點。
    ['near-field', 26 / 771],
    ['deep-field', 23 / 678],
  ] as const)('%s 的密度和改版前相近', (id, before) => {
    const rect = zoneRect(id)
    const open = source.terrain.flatMap((row, y) => row.filter((kind, x) => walkable[kind] && within(rect, { x, y }))).length
    const density = general.filter(s => within(rect, s.at)).length / open
    expect(density).toBeGreaterThan(before * 0.9)
    expect(density).toBeLessThan(before * 1.1)
  })

  it('種類與溫馴比例和改版前相近', () => {
    const kinds = zones.flatMap(z => [...z.shallow, ...z.deep, ...z.tame]).filter(kind => !kind.startsWith('hunt-'))
    expect(new Set(general.map(s => s.kind))).toEqual(new Set(kinds))
    // 改版前 49 個一般生成點裡 6 個溫馴。
    const tame = general.filter(s => zones.some(z => z.tame.includes(s.kind))).length / general.length
    expect(tame).toBeGreaterThan(6 / 49 * 0.9)
    expect(tame).toBeLessThan(6 / 49 * 1.1)
  })

  it('兩個首領沿用 id，各自比同區的生成點離入口遠；淺處怪都比深處怪近', () => {
    expect(source.bossSpawns.map(s => [s.id, s.kind])).toEqual([['near-field-boss', 'ash-broodmother'], ['deep-field-boss', 'ash-packlord']])
    zones.forEach((zone, i) => {
      const rect = zoneRect(zone.id)
      const here = spawns.filter(s => within(rect, s.at))
      expect(Math.max(...here.map(s => distance(s.at))), zone.id).toBeLessThan(distance(source.bossSpawns[i]!.at))
      const shallow = here.filter(s => zone.shallow.includes(s.kind)).map(s => distance(s.at))
      const deep = here.filter(s => zone.deep.includes(s.kind)).map(s => distance(s.at))
      expect(Math.max(...shallow), zone.id).toBeLessThan(Math.min(...deep))
    })
  })

  it('同圖生成點至少相隔 3 格', () => {
    const all = [...spawns, ...source.bossSpawns]
    expect(Math.min(...all.flatMap((a, i) => all.slice(i + 1).map(b => chebyshev(a.at, b.at))))).toBeGreaterThanOrEqual(3)
  })

  it('獵物沿用種類與重生計時 id，走得到、離官道遠、彼此分開', () => {
    const hunted = spawns.filter(s => s.timerId !== undefined)
    // 改版前野外的獵物與計時 id。
    expect(hunted.map(s => s.timerId)).toEqual(['hunt-ash-moth', 'hunt-reed-eye', 'hunt-bell-toad', 'hunt-road-bandit'])
    const road = roadTiles(world, 'field')
    for (const { at: tile } of hunted) {
      expect(distances.has(key(tile))).toBe(true)
      expect(Math.min(...road.map(t => chebyshev(t, at('field', tile))))).toBeGreaterThanOrEqual(5)
    }
    const apart = hunted.flatMap((a, i) => hunted.slice(i + 1).map(b => chebyshev(a.at, b.at)))
    expect(Math.min(...apart)).toBeGreaterThanOrEqual(12)
  })

  it('城門外最近的怪是最低等的被動怪', () => {
    const nearest = [...spawns].sort((a, b) => distance(a.at) - distance(b.at))[0]!
    expect(nearest.kind).toBe('ash-beetle')
    expect(huntKinds[nearest.kind]!.behaviour).toBe('passive')
    expect(distance(nearest.at)).toBeLessThanOrEqual(8)
    expect(isWalkable(source, nearest.at)).toBe(true)
  })
})
