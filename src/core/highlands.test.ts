import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { highlandsCamp } from '../data/highlands-map'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { planGuide } from './guide'
import { portalAt, walkable, type Tile } from './map'
import { outdoorRegions, physicalMap, toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { chebyshev } from './sight'
import { routeOf } from './test-places'
import { threats } from './test-roads'
import { distancesFrom, key } from './world-paths'
import type { World } from './world'

const world = withOverland(huntWorld)
const at = (mapId: string, tile: Tile) => toWorld(world, mapId, tile)
const source = huntWorld.maps.highlands!
const land = physicalMap(world, 'town')
const townSpawn = land.spawn
const keepSpawn = physicalMap(world, 'keep').spawn

/** 爐火鎮東門、野外接點、灰沼山口兩側的落腳點（大陸座標）。 */
const landings = [
  at('highlands', { x: 1, y: 13 }), at('highlands', { x: 1, y: 14 }), at('town', { x: 40, y: 9 }), at('town', { x: 40, y: 10 }),
  at('highlands', { x: 1, y: 48 }), at('field', { x: 70, y: 24 }),
  at('highlands', { x: 50, y: 64 }), at('marsh', { x: 32, y: 1 }),
]
/** 山口兩側落腳點之間的格子。 */
const passMouth = [-1, 0, 1, 2].map(dy => at('highlands', { x: 50, y: 64 + dy }))
/** 高地沒有怪、灰沼沒有一般怪：量步行時間時不受打鬥影響。 */
const calm = withOverland({
  ...huntWorld, maps: { ...huntWorld.maps, highlands: { ...source, monsterSpawns: [] }, marsh: { ...huntWorld.maps.marsh!, monsterSpawns: [] } },
})

function arrive(mapId: string, tile: Tile, save: SaveData = zoneFixture('warden', 'near-field'), scene: World = world) {
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world: scene, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1),
    save: { ...save, player: { mapId, ...tile } },
  })
}

const walkTo = (game: ReturnType<typeof createGame>, to: Tile) => {
  expect(game.dispatch({ type: 'move', to })).toEqual({ ok: true })
  let elapsed = 0
  while (game.snapshot().player.destination && elapsed < 120_000) {
    game.advance(100)
    elapsed += 100
  }
  expect(game.snapshot().player).toMatchObject(to)
  return elapsed
}

describe('風鳴高地在大陸上的位置與接口', () => {
  it('左上角 (132,0)、98×66', () => {
    expect(outdoorRegions(world).find(r => r.id === 'highlands')).toMatchObject({ x: 132, y: 0, width: 98, height: 66 })
  })

  it('入口是爐火鎮東門外的落腳點，東門兩格寬開在大路盡頭', () => {
    expect(source.entrance).toEqual({ x: 1, y: 13 })
    expect(huntWorld.maps.town!.portals.filter(p => p.to === 'highlands').map(p => [p.at, p.arrival]))
      .toEqual([[{ x: 41, y: 9 }, { x: 1, y: 13 }], [{ x: 41, y: 10 }, { x: 1, y: 14 }]])
    expect(source.portals.filter(p => p.to === 'town').map(p => p.arrival)).toEqual([{ x: 40, y: 9 }, { x: 40, y: 10 }])
  })

  it('野外接點只有一處，舊的暫時接點收掉', () => {
    expect(source.portals.filter(p => p.to === 'field')).toEqual([{ at: { x: 0, y: 48 }, to: 'field', arrival: { x: 70, y: 24 } }])
    expect(huntWorld.maps.field!.portals.filter(p => p.to === 'highlands')).toEqual([{ at: { x: 71, y: 24 }, to: 'highlands', arrival: { x: 1, y: 48 } }])
  })

  it('南緣只有通往灰沼的一處山口', () => {
    expect(source.terrain[65]!.flatMap((kind, x) => (walkable[kind] ? [x] : []))).toEqual([50])
    expect(portalAt(source, { x: 50, y: 65 })?.to).toBe('marsh')
  })

  it('爐火鎮出生點到灰冠堡出生點走東側小徑約 151 步，走起來 20 到 40 秒', () => {
    const route = routeOf(land, townSpawn, keepSpawn)
    // 票 20：白模的 151 步，上下各留 5%。
    expect(route.length - 1).toBeGreaterThanOrEqual(143)
    expect(route.length - 1).toBeLessThanOrEqual(159)
    const game = arrive('town', physicalMap(huntWorld, 'town').spawn, zoneFixture('warden', 'near-field'), calm)
    const elapsed = walkTo(game, keepSpawn)
    expect(elapsed).toBeGreaterThanOrEqual(20_000)
    expect(elapsed).toBeLessThanOrEqual(40_000)
  })

  it('走進灰沼時報出等級範圍', () => {
    const game = arrive('highlands', { x: 50, y: 62 }, zoneFixture('warden', 'near-field'), calm)
    game.drainEvents()
    walkTo(game, at('marsh', { x: 32, y: 6 }))
    expect(game.drainEvents()).toContainEqual({ type: 'zone-entered', zoneId: 'grey-marsh', name: '灰沼', from: 27, to: 34 })
  })

  // 票 20 補充決定：避不開越級區時走最高等級段下限最低的路；灰沼 27 級起，荒原 15 級起。
  // 野外往餘燼渡的官道本身穿過 5 級起的野外深處，所以 4 級以下多列這一區。
  it.each([
    { level: 1, crossed: ['deep-field', 'rust-waste'] },
    { level: 4, crossed: ['deep-field', 'rust-waste'] },
    { level: 5, crossed: ['rust-waste'] },
    { level: 14, crossed: ['rust-waste'] },
    { level: 15, crossed: [] },
    { level: 26, crossed: [] },
  ])('$level 級從爐火鎮引路到灰冠堡走官道', ({ level, crossed }) => {
    const guide = planGuide(world, { mapId: 'town', at: townSpawn, level, foundStairs: [] }, { mapId: 'keep', at: huntWorld.maps.keep!.spawn })!
    expect(guide.maps).toEqual(['town', 'field', 'ferry', 'wastes', 'keep'])
    expect(guide.crossed.map(zone => zone.id)).toEqual(crossed)
  })

  it('27 級起引路改走東側小徑', () => {
    const guide = planGuide(world, { mapId: 'town', at: townSpawn, level: 27, foundStairs: [] }, { mapId: 'keep', at: huntWorld.maps.keep!.spawn })!
    expect(guide.maps).toEqual(['town', 'highlands', 'marsh', 'keep'])
    expect(guide.crossed).toEqual([])
  })

  it.each([
    ['highlands', { x: 50, y: 64 }, 'town', townSpawn],
    ['marsh', { x: 32, y: 1 }, 'keep', keepSpawn],
  ] as const)('山口的 %s 側用回城卷軸回 %s', (mapId, tile, home, spawn) => {
    const save = zoneFixture('warden', 'deep-field')
    const game = arrive(mapId, tile, { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] } })
    expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId: home, player: spawn })
  })

  it('在高地死亡回爐火鎮', () => {
    const wolf = source.monsterSpawns.find(s => s.kind === 'ash-wolf')!
    const game = arrive('highlands', wolf.at)
    for (let t = 0; t < 60_000 && game.snapshot().mapId !== 'town'; t += 200) game.advance(200)
    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId: 'highlands' }))
    expect(game.snapshot()).toMatchObject({ mapId: 'town', player: townSpawn, boundSettlement: 'ember-hearth' })
  })
})

describe('風鳴高地的怪物配置', () => {
  const zone = huntWorld.zones.find(z => z.id === 'deep-field')!
  const general = baseWorld.maps.highlands!.monsterSpawns
  const hunted = source.monsterSpawns.filter(s => s.timerId !== undefined)
  const distances = distancesFrom(source, [source.entrance!])
  const distance = (tile: Tile) => distances.get(key(tile))!
  const trail = source.terrain.flatMap((row, y) => row.flatMap((kind, x) => (kind === 'rubble' ? [{ x, y }] : [])))

  it('密度、種類與溫馴比例和改版前相近', () => {
    const open = source.terrain.flat().filter(kind => walkable[kind]).length
    // 改版前：1328 格可走、21 個一般生成點，其中 2 個溫馴。
    const before = 21 / 1328
    expect(general.length / open).toBeGreaterThan(before * 0.9)
    expect(general.length / open).toBeLessThan(before * 1.1)
    // 改版前高地的一般怪種類。
    expect(new Set(general.map(s => s.kind))).toEqual(new Set([
      'ash-wolf', 'ember-crow', 'cinder-spitter', 'web-spinner', 'nut-slinger', 'ghost-orchid', 'fork-adder', 'ink-owl', 'shaggy-fern',
      'scorch-gazelle', 'cinder-boar', 'moon-lynx', 'root-sentry', 'quill-ape', 'veil-hunter',
    ]))
    const tame = general.filter(s => zone.tame.includes(s.kind)).length / general.length
    expect(tame).toBeGreaterThan(2 / 21 * 0.9)
    expect(tame).toBeLessThan(2 / 21 * 1.1)
  })

  it('淺處怪都比深處怪離入口近', () => {
    const shallow = general.filter(s => zone.shallow.includes(s.kind)).map(s => distance(s.at))
    const deep = general.filter(s => zone.deep.includes(s.kind)).map(s => distance(s.at))
    expect(Math.max(...shallow)).toBeLessThan(Math.min(...deep))
  })

  it('同圖生成點至少相隔 3 格', () => {
    const all = source.monsterSpawns
    expect(Math.min(...all.flatMap((a, i) => all.slice(i + 1).map(b => chebyshev(a.at, b.at))))).toBeGreaterThanOrEqual(3)
  })

  it('獵物沿用種類與重生計時 id，走得到、離小徑遠、彼此分開', () => {
    expect(hunted.map(s => s.timerId)).toEqual(['hunt-ember-claw', 'hunt-silk-glider'])
    for (const { at: tile } of hunted) {
      expect(distances.has(key(tile))).toBe(true)
      expect(Math.min(...trail.map(t => chebyshev(t, tile)))).toBeGreaterThanOrEqual(5)
    }
    expect(chebyshev(hunted[0]!.at, hunted[1]!.at)).toBeGreaterThanOrEqual(12)
  })

  it('東門、野外接點與山口兩側的落腳點都不被主動怪看到', () => {
    for (const mapId of ['highlands', 'field', 'marsh']) expect(threats(world, mapId, landings)).toEqual([])
  })

  it('山口兩側 12 格內沒有主動怪', () => {
    const near = [...land.monsterSpawns, ...land.bossSpawns]
      .filter(s => huntKinds[s.kind]!.behaviour === 'aggressive' && passMouth.some(p => chebyshev(p, s.at) <= 12))
    expect(near).toEqual([])
  })

  it('獵營的建物格與畫面讀的營地資料一致', () => {
    const tiles = highlandsCamp.flatMap(({ x, y, size }) => Array.from({ length: size * size }, (_, i) => ({ x: x + i % size, y: y + Math.floor(i / size) })))
    expect(tiles.map(({ x, y }) => source.terrain[y]![x])).toEqual(tiles.map(() => 'building'))
  })
})
