import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { portalAt, tileOf, walkable, type Tile } from './map'
import { planGuide } from './guide'
import { outdoorRegions, physicalMap, toWorld, withOverland } from './overland'
import { Pathfinder } from './pathfinding'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { chebyshev } from './sight'
import { reachableAcrossSpaces, threats } from './test-roads'
import { distancesFrom, key } from './world-paths'
import type { World } from './world'

const world = withOverland(huntWorld)
const at = (mapId: string, tile: Tile) => toWorld(world, mapId, tile)
const source = huntWorld.maps.canyon!
const canyon = physicalMap(world, 'canyon')
const keepSpawn = physicalMap(world, 'keep').spawn
const fixture = zoneFixture('warden', 'scorch-canyon')

function arrive(mapId: string, tile: Tile, save: SaveData = fixture, seed = 1, scene: World = world) {
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world: scene, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(seed),
    save: { ...save, player: { mapId, ...tile } },
  })
}

/** 灰冠堡南門外的落腳點（峽谷當地座標）。 */
const gateLandings = [{ x: 13, y: 1 }, { x: 14, y: 1 }]
/** 西側小徑進峽谷處：兩邊的落腳點，與小徑起點（灰沼交界）的兩端。 */
const trailLanding = { x: 1, y: 15 }
const trailBack = { x: 96, y: 31 }
const trailStart = { x: 90, y: 1 }
/** 熄燈聖殿口外的落腳點。 */
const templeLanding = { x: 18, y: 59 }
const deepSpot = { x: 20, y: 52 }

const walkTo = (game: ReturnType<typeof createGame>, to: Tile) => {
  expect(game.dispatch({ type: 'move', to })).toEqual({ ok: true })
  for (let t = 0; t < 120_000 && game.snapshot().player.destination; t += 200) game.advance(200)
  expect(game.snapshot().player).toMatchObject(to)
}

describe('焦風峽谷在大陸上的位置', () => {
  it('左上角 (182,146)、48×68', () => {
    expect(outdoorRegions(world).find(r => r.id === 'canyon')).toMatchObject({ x: 182, y: 146, width: 48, height: 68 })
  })

  it('入口是灰冠堡南門外的落腳點', () => {
    expect(source.entrance).toEqual(gateLandings[0])
    expect(source.portals.filter(p => p.to === 'keep').map(p => p.at)).toEqual([{ x: 13, y: 0 }, { x: 14, y: 0 }])
    expect(huntWorld.maps.keep!.portals.filter(p => p.to === 'canyon').map(p => [p.at, p.arrival]))
      .toEqual([[{ x: 13, y: 25 }, gateLandings[0]], [{ x: 14, y: 25 }, gateLandings[1]]])
  })

  it('西側小徑在荒原與峽谷成對相接', () => {
    expect(source.portals.filter(p => p.to === 'wastes')).toEqual([{ at: { x: 0, y: 15 }, to: 'wastes', arrival: trailBack }])
    expect(huntWorld.maps.wastes!.portals.filter(p => p.to === 'canyon')).toEqual([{ at: { x: 97, y: 31 }, to: 'canyon', arrival: trailLanding }])
  })

  it('聖殿口在峽谷最南端，聖殿北口接回這裡', () => {
    expect(source.portals.filter(p => p.to === 'temple').map(p => p.at)).toEqual([{ x: 18, y: 60 }, { x: 19, y: 60 }])
    expect(huntWorld.maps.temple!.portals.filter(p => p.to === 'canyon').map(p => p.arrival)).toEqual([templeLanding, { x: 19, y: 59 }])
    expect(source.terrain.slice(61).every(row => row.every(kind => !walkable[kind]))).toBe(true)
  })

  it.each([
    ['北門', 'keep', () => huntWorld.maps.keep!.spawn],
    ['西側小徑', 'wastes', () => trailStart],
  ] as const)('從%s走進峽谷深處再走回，不換場景', (_, mapId, tile) => {
    const game = arrive(mapId, tile())
    walkTo(game, at('canyon', deepSpot))
    walkTo(game, at(mapId, tile()))
    expect(game.drainEvents().filter(e => e.type === 'map-changed')).toEqual([])
  })

  it('整座灰冠堡封住仍能由小徑走到聖殿口', () => {
    const map = physicalMap(world, 'keep')
    const keep = outdoorRegions(world).find(r => r.id === 'keep')!
    const terrain = map.terrain.map((row, y) => row.map((kind, x) =>
      x >= keep.x && x < keep.x + keep.width && y >= keep.y && y < keep.y + keep.height ? 'cliff' as const : kind))
    expect(distancesFrom({ ...map, terrain }, [at('wastes', trailStart)]).has(key(at('canyon', templeLanding)))).toBe(true)
  })

  it('灰冠堡出生點到聖殿口是白模的 81 步上下', () => {
    const route = new Pathfinder(canyon).findNearest(keepSpawn, at('canyon', templeLanding))
    expect(route.at(-1)).toEqual(at('canyon', templeLanding))
    // 票 21 第 4 點：81 步，上下各留 5%。
    expect(route.length).toBeGreaterThanOrEqual(77)
    expect(route.length).toBeLessThanOrEqual(85)
  })

  it('從爐火鎮穿過場景切換點仍走得到每一個練功區', () => {
    const reached = reachableAcrossSpaces(world)
    const missing = world.zones.filter(zone => !zone.maps.some(({ mapId }) =>
      world.maps[mapId]!.bossSpawns.some(boss => reached.has((world.outdoors![mapId] ? 'overland' : mapId) + ':' + key(at(mapId, boss.at))))))
    expect(missing.map(zone => zone.id)).toEqual([])
  })

  it('低等角色從灰冠堡引路到峽谷深處，照引路算的路走到', () => {
    const calm = withOverland({ ...huntWorld, maps: { ...huntWorld.maps, canyon: { ...source, monsterSpawns: [] } } })
    const low = zoneFixture('warden', 'near-field')
    const game = arrive('keep', huntWorld.maps.keep!.spawn, low, 1, calm)
    const to = at('canyon', deepSpot)
    const guide = planGuide(calm, { mapId: 'keep', at: keepSpawn, level: low.character!.level, foundStairs: [] }, { mapId: 'canyon', at: deepSpot })!
    expect(guide.tiles.at(-1)).toEqual(to)
    expect(game.dispatch({ type: 'move', to, guided: true })).toEqual({ ok: true })
    const walked = new Set<string>()
    for (let t = 0; t < 120_000 && game.snapshot().player.destination; t += 100) {
      game.advance(100)
      walked.add(key(tileOf(game.snapshot().player)))
    }
    expect(game.snapshot().player).toMatchObject(to)
    expect([...walked].filter(tile => !guide.tiles.some(step => key(step) === tile) && tile !== key(keepSpawn))).toEqual([])
  })
})

describe('在峽谷死亡與回城', () => {
  it('在峽谷死亡回灰冠堡', () => {
    const low = zoneFixture('warden', 'near-field')
    const vulture = source.monsterSpawns.find(s => s.kind === 'canyon-vulture')!
    const game = arrive('canyon', vulture.at, low)
    for (let t = 0; t < 60_000 && game.snapshot().mapId !== 'keep'; t += 200) game.advance(200)
    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId: 'canyon' }))
    expect(game.snapshot()).toMatchObject({ mapId: 'keep', player: keepSpawn, boundSettlement: 'ashen-keep' })
  })

  it('在峽谷用回城卷軸回灰冠堡', () => {
    const game = arrive('canyon', source.entrance!, { ...fixture, inventory: { ...fixture.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] } })
    expect(game.snapshot()).toMatchObject({ zone: { id: 'scorch-canyon' }, boundSettlement: 'ashen-keep' })
    expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId: 'keep', player: keepSpawn })
  })
})

describe('焦風峽谷的怪物配置', () => {
  const zone = huntWorld.zones.find(z => z.id === 'scorch-canyon')!
  const spawns = source.monsterSpawns
  const boss = source.bossSpawns[0]!
  const distances = distancesFrom(source, [source.entrance!])
  const distance = (tile: Tile) => distances.get(key(tile))!
  const general = baseWorld.maps.canyon!.monsterSpawns
  const trail = source.terrain.flatMap((row, y) => row.flatMap((kind, x) => (kind === 'rubble' ? [{ x, y }] : [])))

  it('密度、種類與溫馴比例和改版前相近', () => {
    const open = source.terrain.flat().filter(kind => walkable[kind]).length
    // 改版前：1287 格可走、22 個一般生成點，其中 4 個溫馴。
    const before = 22 / 1287
    expect(general.length / open).toBeGreaterThan(before * 0.9)
    expect(general.length / open).toBeLessThan(before * 1.1)
    expect(new Set(general.map(s => s.kind))).toEqual(new Set([...zone.shallow, ...zone.deep, ...zone.tame].filter(kind => !kind.startsWith('hunt-'))))
    const tame = general.filter(s => zone.tame.includes(s.kind)).length / general.length
    expect(tame).toBeGreaterThan(0.15)
    expect(tame).toBeLessThan(0.21)
  })

  it('首領沿用 id，比所有生成點離入口遠，淺處怪都比深處怪近', () => {
    expect(boss).toMatchObject({ id: 'canyon-boss', kind: 'gale-lord' })
    expect(Math.max(...spawns.map(s => distance(s.at)))).toBeLessThan(distance(boss.at))
    const shallow = spawns.filter(s => zone.shallow.includes(s.kind)).map(s => distance(s.at))
    const deep = spawns.filter(s => zone.deep.includes(s.kind)).map(s => distance(s.at))
    expect(Math.max(...shallow)).toBeLessThan(Math.min(...deep))
  })

  it('同圖生成點至少相隔 3 格', () => {
    const all = [...spawns, boss]
    expect(Math.min(...all.flatMap((a, i) => all.slice(i + 1).map(b => chebyshev(a.at, b.at))))).toBeGreaterThanOrEqual(3)
  })

  it('獵物沿用種類與重生計時 id，走得到、離小徑遠、彼此分開', () => {
    const hunted = spawns.filter(s => s.timerId !== undefined)
    // 改版前峽谷的獵物與計時 id。
    expect(hunted.map(s => s.timerId)).toEqual(['hunt-basalt-ox', 'hunt-rust-talon', 'hunt-storm-gibbon', 'hunt-exile-blade', 'hunt-ember-gazelle', 'hunt-gale-vulture', 'hunt-aurora-archer', 'hunt-wind-duelist'])
    for (const { at: tile } of hunted) {
      expect(distances.has(key(tile))).toBe(true)
      expect(portalAt(source, tile)).toBeUndefined()
      expect(Math.min(...trail.map(t => chebyshev(t, tile)))).toBeGreaterThanOrEqual(5)
    }
    const apart = hunted.flatMap((a, i) => hunted.slice(i + 1).map(b => chebyshev(a.at, b.at)))
    expect(Math.min(...apart)).toBeGreaterThanOrEqual(12)
  })

  it('峽谷入口、小徑兩端與聖殿口的落腳點都不被主動怪看到', () => {
    const canyonTiles = [...gateLandings, trailLanding, templeLanding, { x: 19, y: 59 }].map(tile => at('canyon', tile))
    const elsewhere = [at('wastes', trailBack), at('wastes', trailStart), at('marsh', { x: 24, y: 62 }), ...[13, 14].map(x => at('keep', { x, y: 24 }))]
    for (const mapId of ['canyon', 'wastes']) expect(threats(world, mapId, [...canyonTiles, ...elsewhere])).toEqual([])
  })
})
