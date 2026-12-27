import { describe, expect, it } from 'vitest'
import { quests } from '../data/quests'
import { rateRules } from '../data/rates'
import { world as formalWorld } from '../data/world'
import { gatesTo, landing } from './test-places'
import { trainingZones } from '../data/zones'
import { bossCommand } from './balance-bot-support'
import { createBalanceGame } from './balance-game'
import { mulberry32 } from './random'
import { runBalanceBot } from './balance-bot'
import { zoneFixture } from './balance-fixture'
import { parseMap, tileOf, type NpcDef, type Portal, type Rect, type Tile } from './map'
import { withOverland } from './overland'
import { completeZones, testZone } from './test-worlds'
import type { World } from './world'
import { zoneMonsters } from './zones'

/**
 * 找路的行為經由平衡機器人驗：小型世界裡從營地出發，走到鏽蝕荒原這一格的目的地 wastes，
 * 看它途中換過哪些地圖。
 */
const gate = (at: Tile, to: string, arrival: Tile = { x: 1, y: 0 }): Portal => ({ at, to, arrival })

/** 一列寬 width 格的通道：從西端 (1, 0) 進來，走到東端的切換點到下一張圖。 */
const strip = (width: number, to: string, arrival?: Tile) =>
  parseMap(['.'.repeat(width)], { x: 1, y: 0 }, [], { entrance: { x: 1, y: 0 }, portals: [gate({ x: width - 1, y: 0 }, to, arrival)] })

const openCamp = ['.....', '.....', '.....']

/** 營地預設 5×3，機器人站在 (0, 1)；exits 是它的出口。 */
const campMap = (exits: readonly Portal[], rows: readonly string[] = openCamp, npcs: readonly NpcDef[] = []) =>
  parseMap(rows, { x: 0, y: 1 }, [], { entrance: { x: 0, y: 1 }, portals: exits, npcs })

const wastesMap = parseMap(['......', '......'], { x: 1, y: 0 }, [], { entrance: { x: 1, y: 0 } })

interface ZoneSpec {
  /** 這一區等級段下限；角色是 15 級。 */
  readonly from: number
  readonly maps: readonly (string | { readonly mapId: string; readonly rect?: Rect })[]
}

/** 任務表要求目標怪物都在任務 NPC 據點服務的區裡。 */
const questPrey = trainingZones.flatMap(zoneMonsters)

/** maps 之外的地圖都屬於 1 級起的區；high 有給就另成一區，兩區共用的圖由 lowRects 給低等區的範圍。 */
function worldOf(maps: World['maps'], high?: ZoneSpec, lowRects: Readonly<Record<string, Rect>> = {}, outdoors?: World['outdoors']): World {
  // 機器人用正式任務表開局，任務 NPC 都要在世界裡。
  const givers = [...new Set(quests.map(quest => quest.npc))]
  const width = Math.max(3, givers.length)
  const home = parseMap(['.'.repeat(width), '.'.repeat(width)], { x: 0, y: 0 }, [], {
    name: '據點',
    settlement: { id: 'ember-ferry', name: '據點', teleportFee: 0 },
    safeZone: [{ x: 0, y: 0, width, height: 2 }],
    npcs: givers.map((id, x) => ({ id, role: 'quest-giver', name: id, at: { x, y: 1 } })),
    portals: [gate({ x: 2, y: 0 }, 'camp', { x: 0, y: 1 })],
  })
  const entries = (spec: ZoneSpec['maps']) => spec.map(entry => (typeof entry === 'string' ? { mapId: entry } : entry))
  const taken = new Set((high?.maps ?? []).flatMap(entry => (typeof entry === 'string' ? [entry] : [])))
  const low = Object.keys(maps).filter(id => !taken.has(id)).map(id => ({ mapId: id, ...(lowRects[id] && { rect: lowRects[id] }) }))
  const zone = (id: string, from: number, to: number, spec: ZoneSpec['maps']) =>
    testZone(id, 'ember-ferry', { levels: { from, to }, maps: entries(spec), boss: 'rust-crown-lord', shallow: id === 'low' ? questPrey : [] })
  return completeZones({
    maps: { home, ...maps },
    ...(outdoors && { outdoors }),
    start: 'home',
    zones: [zone('low', 1, high?.from ?? 99, low), ...(high ? [zone('high', high.from, 99, high.maps)] : [])],
  })
}

/** 機器人往練功區走時依序換到的地圖與落腳格（不含起點那張）。 */
function arrivals(world: World, start = { mapId: 'camp', x: 0, y: 1 }, zone = 'rust-waste'): readonly { readonly mapId: string; readonly x: number; readonly y: number }[] {
  const save = zoneFixture('warden', zone)
  const walked = [start]
  runBalanceBot({
    classId: 'warden', rates: rateRules.defaults, seed: 1, limitMs: 30_000,
    cell: { zone, world, save: { ...save, player: start } },
    // 走過戶外接道不換場景，跨進另一個練功區時看得到目前的地圖。
    onEvent(_event, snap) {
      if (snap.mapId !== walked.at(-1)!.mapId) walked.push({ mapId: snap.mapId, ...tileOf(snap.player) })
    },
  })
  return walked.slice(1)
}

const mapsWalked = (world: World) => arrivals(world).map(arrival => arrival.mapId)

describe('找路：算步數', () => {
  it('以走路步數算最短路，不以經過的圖數計', () => {
    const world = worldOf({
      camp: campMap([gate({ x: 4, y: 0 }, 'long'), gate({ x: 4, y: 2 }, 'a')]),
      long: strip(30, 'wastes'),
      a: strip(4, 'b'),
      b: strip(4, 'wastes'),
      wastes: wastesMap,
    })
    expect(mapsWalked(world)).toEqual(['a', 'b', 'wastes'])
  })
})

const top = { x: 4, y: 0 }
const bottom = { x: 4, y: 2 }

/** 上方出口走 4 格的近路、下方出口走 20 格的遠路，兩條都到 wastes。 */
const forked = { camp: campMap([gate(top, 'near'), gate(bottom, 'far')]), near: strip(4, 'wastes'), far: strip(20, 'wastes'), wastes: wastesMap }

describe('找路：避開越級區', () => {
  it.each([
    { from: 16, expected: ['far', 'wastes'], name: '近路的等級段下限高於角色等級就繞遠路' },
    { from: 15, expected: ['near', 'wastes'], name: '下限等於角色等級不算越級' },
  ])('$name', ({ from, expected }) => {
    expect(mapsWalked(worldOf(forked, { from, maps: ['near'] }))).toEqual(expected)
  })

  it('目的地所在的練功區例外：同區的近路照走', () => {
    expect(mapsWalked(worldOf(forked, { from: 30, maps: ['wastes', 'near'] }))).toEqual(['near', 'wastes'])
  })

  it('起點所在的練功區例外：已經在裡面，同區的近路照走', () => {
    expect(mapsWalked(worldOf(forked, { from: 30, maps: ['camp', 'near'] }))).toEqual(['near', 'wastes'])
  })

  it('避開後無路可走才穿過', () => {
    const world = worldOf({ camp: campMap([gate(top, 'near')]), near: strip(4, 'wastes'), wastes: wastesMap }, { from: 30, maps: ['near'] })
    expect(mapsWalked(world)).toEqual(['near', 'wastes'])
  })

  it('非穿過不可時，越級格數少的路優先於步數短的路', () => {
    const world = worldOf({
      camp: campMap([gate(top, 'wide'), gate(bottom, 'long')]),
      wide: strip(10, 'wastes'),
      long: strip(30, 'narrow'),
      narrow: strip(4, 'wastes'),
      wastes: wastesMap,
    }, { from: 30, maps: ['wide', 'narrow'] })
    expect(mapsWalked(world)).toEqual(['long', 'narrow', 'wastes'])
  })

  // mid 上半（y 0）是低等區，下半是高等區。
  it.each([
    { row: 0, expected: ['mid', 'wastes'], name: '只走低等的那一半就可以穿過' },
    { row: 2, expected: ['far', 'wastes'], name: '要走高等的那一半就避開' },
  ])('一張圖分屬兩區時逐格判斷：$name', ({ row, expected }) => {
    const mid = parseMap(['......', '......', '......'], { x: 1, y: row }, [], { entrance: { x: 1, y: row }, portals: [gate({ x: 5, y: row }, 'wastes')] })
    const world = worldOf(
      { camp: campMap([gate(top, 'mid', { x: 1, y: row }), gate(bottom, 'far')]), mid, far: strip(20, 'wastes'), wastes: wastesMap },
      { from: 30, maps: [{ mapId: 'mid', rect: { x: 0, y: 1, width: 6, height: 2 } }] },
      { mid: { x: 0, y: 0, width: 6, height: 1 } },
    )
    expect(mapsWalked(world)).toEqual(expected)
  })

  it('目的地圖分屬兩區而沒指定落點時，從高等那一半進去也算穿過', () => {
    const world = worldOf(
      { camp: campMap([gate(top, 'near'), gate(bottom, 'far')]), near: strip(4, 'wastes', { x: 1, y: 1 }), far: strip(20, 'wastes'), wastes: wastesMap },
      { from: 30, maps: [{ mapId: 'wastes', rect: { x: 0, y: 1, width: 6, height: 1 } }] },
      { wastes: { x: 0, y: 0, width: 6, height: 1 } },
    )
    expect(mapsWalked(world)).toEqual(['far', 'wastes'])
  })
})

describe('找路：戶外接道跨界的步數', () => {
  // 營地正南接 wastes。走接道是 3 步到切換點、再跨界 2 步；地道是 2 步到入口，加地道裡的步數。
  const bordering = (tunnel: number) => {
    const wastes = parseMap(['......', '......'], { x: 3, y: 1 }, [], { entrance: { x: 3, y: 1 }, portals: [gate({ x: 3, y: 0 }, 'camp', { x: 3, y: 1 })] })
    return worldOf(
      { camp: campMap([gate({ x: 3, y: 2 }, 'wastes', { x: 3, y: 1 }), gate({ x: 2, y: 0 }, 'tunnel')]), tunnel: strip(tunnel, 'wastes'), wastes },
      { from: 15, maps: ['wastes'] },
      undefined,
      { camp: { x: 5, y: 0 }, wastes: { x: 5, y: 3 } },
    )
  }

  describe.each([
    { name: '沒有拼接地形', stitch: (world: World) => world },
    { name: '拼成連續戶外', stitch: withOverland },
  ])('$name', ({ stitch }) => {
    it.each([
      { tunnel: 4, expected: ['tunnel', 'wastes'], name: '跨界的 2 步算進去，地道的 4 步比接道的 5 步短' },
      { tunnel: 6, expected: ['wastes'], name: '跨界只算 2 步，接道的 5 步比地道的 6 步短' },
    ])('$name', ({ tunnel, expected }) => {
      expect(mapsWalked(stitch(bordering(tunnel)))).toEqual(expected)
    })
  })
})

describe('找路：地形', () => {
  /** 近的上方出口與稍遠的下方出口，兩條都到 wastes。 */
  const twoWays = (camp: ReturnType<typeof parseMap>, far: number) =>
    worldOf({ camp, near: strip(4, 'wastes'), far: strip(far, 'wastes'), wastes: wastesMap })

  it('NPC 站的格子不能通行', () => {
    const guards = [0, 1].map(y => ({ id: 'guard-' + y, role: 'guard' as const, name: '守衛', line: '止步', at: { x: 2, y } }))
    const camp = campMap([gate({ x: 3, y: 0 }, 'near'), gate(bottom, 'far')], openCamp, guards)
    expect(mapsWalked(twoWays(camp, 4))).toEqual(['far', 'wastes'])
  })

  it('斜走不切牆角', () => {
    const camp = campMap([gate(top, 'near'), gate(bottom, 'far')], ['..#..', '..#.#', '.....'])
    expect(mapsWalked(twoWays(camp, 5))).toEqual(['far', 'wastes'])
  })

  it('不能穿過別的場景切換點走到後面的出口', () => {
    const camp = campMap(
      [gate({ x: 2, y: 1 }, 'side'), gate({ x: 4, y: 1 }, 'near'), gate({ x: 4, y: 3 }, 'far')],
      ['..#..', '.....', '..#..', '.....'],
    )
    const side = parseMap(['...'], { x: 1, y: 0 }, [], { entrance: { x: 1, y: 0 } })
    const world = worldOf({ camp, side, near: strip(4, 'wastes'), far: strip(4, 'wastes'), wastes: wastesMap })
    expect(mapsWalked(world)).toEqual(['far', 'wastes'])
  })
})

describe('找路：平衡機器人不走地監後門', () => {
  /** 8×2 的獨立場景，入口在 (1, 0)：離入口 2 格內的切換點是前門。 */
  const cave = (portals: readonly Portal[] = []) =>
    parseMap(['..........', '..........'], { x: 1, y: 0 }, [], { entrance: { x: 1, y: 0 }, portals })
  // 營地是戶外；前門遠（下方出口）、後門近（起點旁）。
  const front = gate(bottom, 'wastes', { x: 3, y: 0 })
  const back = gate({ x: 1, y: 1 }, 'wastes', { x: 4, y: 0 })
  const outdoorCamp = (gates: readonly Portal[]) => worldOf({ camp: campMap(gates), wastes: cave() }, undefined, {}, { camp: { x: 0, y: 0 } })

  it('後門較近也從前門進：離入口 2 格是前門，3 格是後門', () => {
    expect(arrivals(outdoorCamp([front, back]))).toEqual([{ mapId: 'wastes', x: 3, y: 0 }])
  })

  it('只剩後門可走時才走後門', () => {
    expect(arrivals(outdoorCamp([back]))).toEqual([{ mapId: 'wastes', x: 4, y: 0 }])
  })

  it('出地監也一樣：後門較近仍從前門出去', () => {
    // 落腳點故意和門的遠近相反：出門看的是場景這一側的切換點。
    const exits = cave([gate({ x: 0, y: 0 }, 'wastes', { x: 4, y: 0 }), gate({ x: 7, y: 0 }, 'wastes', { x: 1, y: 0 })])
    const world = worldOf({ camp: campMap([gate(bottom, 'cave', { x: 1, y: 1 })]), cave: exits, wastes: cave() }, undefined, {}, { wastes: { x: 0, y: 0 } })
    expect(arrivals(world, { mapId: 'cave', x: 6, y: 0 })).toEqual([{ mapId: 'wastes', x: 4, y: 0 }])
  })

  it('不在戶外的據點和獨立場景之間也有後門', () => {
    const exits = cave([gate({ x: 0, y: 0 }, 'long'), gate({ x: 7, y: 0 }, 'home', { x: 0, y: 0 })])
    // 穿過據點的話：踏出後門到據點、經營地到 wastes，步數短得多。
    const camp = campMap([gate(top, 'wastes'), gate(bottom, 'cave', { x: 1, y: 1 })])
    const world = worldOf({ camp, cave: exits, long: strip(30, 'wastes'), wastes: wastesMap })
    expect(arrivals(world, { mapId: 'cave', x: 6, y: 0 }).map(arrival => arrival.mapId)).toEqual(['long', 'wastes'])
  })
})

it('從地城北口回野外改往荒原，不會斜踩回地城', () => {
  const route = arrivals(formalWorld, { mapId: 'field', ...landing('dungeon', 'field') })
  expect(route[0]?.mapId).toBe('ferry')
})

it('站在地城南口外要走北口時，不會斜踩進南口', () => {
  const route = arrivals(formalWorld, { mapId: 'field', ...gatesTo('dungeon', 'field').at(-1)!.arrival }, 'dungeon')
  expect(route[0]).toEqual({ mapId: 'dungeon', ...landing('field', 'dungeon') })
})

it.each(['ferry', 'mine'])('從 %s 進荒原挑戰首領時，不會誤踩礦坑南口', from => {
  const player = { mapId: 'wastes', ...landing(from, 'wastes') }
  const game = createBalanceGame(mulberry32(1), { ...zoneFixture('warden', 'shoal'), player })
  for (let step = 0; step < 240; step++) {
    const snap = game.snapshot()
    expect(snap.mapId).toBe('wastes')
    const lord = snap.monsters.find(monster => monster.kind === 'rust-crown-lord')!
    if (lord.hp < lord.maxHp) return
    if (snap.player.target === null && snap.player.destination === null) game.dispatch(bossCommand(game.world, snap, lord))
    game.advance(250)
  }
  throw new Error('未傷到荒原首領')
})

it('從灰冠堡進荒原，追擊途中沒有切換點就直接攻擊首領', () => {
  const player = { mapId: 'wastes', ...landing('keep', 'wastes') }
  const game = createBalanceGame(mulberry32(1), { ...zoneFixture('warden', 'shoal'), player })
  const snap = game.snapshot()
  const lord = snap.monsters.find(monster => monster.kind === 'rust-crown-lord')!
  expect(bossCommand(game.world, snap, lord)).toEqual({ type: 'attack', monsterId: lord.id })
})
