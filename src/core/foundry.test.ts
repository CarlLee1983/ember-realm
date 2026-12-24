import { describe, expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { huntKinds, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { trainingZones } from '../data/zones'
import { world } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { createGame } from './game'
import { isWalkable, portalAt, terrainAt, type GameMap, type MonsterSpawn, type Tile } from './map'
import { withOverland } from './overland'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { beside, landing, packsOf, routeOf, spawnOf } from './test-places'
import { collectUntil } from './test-support'
import { distancesFrom } from './world-paths'

// 地城 2F「廢爐鍛坊」的格局驗收。位置從地圖資料查；走道與死路沒有資料可查，用白模走道的中段與端點座標。
const floors = ['dungeon', 'foundry', 'crypt', 'vault']
const links = floors.slice(1).map((below, index) => [floors[index]!, below] as const)
const foundry = world.maps.foundry!
const ups = foundry.portals.filter(portal => portal.to === 'dungeon').map(portal => portal.at)
const downs = foundry.portals.filter(portal => portal.to === 'crypt').map(portal => portal.at)
const walkableCount = (map: GameMap) => map.terrain.flatMap((row, y) => row.filter((_, x) => isWalkable(map, { x, y }))).length
const steps = (map: GameMap, from: Tile, to: Tile) => routeOf(map, from, to).length - 1

/** 把圓心周圍的格子都填成牆。 */
function sealed(map: GameMap, centre: Tile, radius: number): GameMap {
  return { ...map, terrain: map.terrain.map((row, y) => row.map((terrain, x) => Math.hypot(x - centre.x, y - centre.y) <= radius ? 'building' : terrain)) }
}

/** 每條走道的兩端大廳中心與中段。 */
const lanes: readonly (readonly [Tile, Tile, Tile])[] = ([
  [[87, 22], [82, 8], [70, 14]], [[87, 22], [89, 36], [74, 44]], [[70, 14], [58, 4], [46, 10]], [[70, 14], [64, 25], [48, 32]],
  [[74, 44], [63, 37], [48, 32]], [[74, 44], [89, 57], [78, 74]], [[74, 44], [64, 54], [50, 58]], [[46, 10], [34, 12], [20, 16]],
  [[48, 32], [38, 35], [24, 37]], [[20, 16], [6, 25], [24, 37]], [[24, 37], [6, 52], [11, 79]], [[24, 37], [33, 48], [50, 58]],
  [[50, 58], [53, 70], [50, 84]], [[78, 74], [70, 91], [50, 84]], [[50, 84], [37, 85], [27, 65]], [[27, 65], [25, 86], [11, 79]],
] as const).map(points => points.map(([x, y]) => ({ x, y })) as unknown as readonly [Tile, Tile, Tile])

/** 死路的岔路口、末端與中段。 */
const deadEnds = [
  { junction: { x: 46, y: 10 }, middle: { x: 47, y: 19 }, tip: { x: 40, y: 22 } },
  { junction: { x: 20, y: 16 }, middle: { x: 23, y: 26 }, tip: { x: 30, y: 24 } },
  { junction: { x: 74, y: 44 }, middle: { x: 77, y: 30 }, tip: { x: 78, y: 20 } },
  { junction: { x: 78, y: 74 }, middle: { x: 68, y: 73 }, tip: { x: 65, y: 82 } },
  { junction: { x: 50, y: 58 }, middle: { x: 41, y: 60 }, tip: { x: 40, y: 67 } },
  { junction: { x: 78, y: 74 }, middle: { x: 88, y: 79 }, tip: { x: 82, y: 92 } },
]

describe('四層相連', () => {
  it('地城練功區由上往下依序是地城、廢爐鍛坊、沉鐘墓廊、封印地庫，相鄰兩層互有切換點', () => {
    expect(trainingZones.find(zone => zone.id === 'dungeon')!.maps.map(entry => entry.mapId)).toEqual(floors)
    expect(foundry.name).toBe('廢爐鍛坊')
    for (const [above, below] of links) {
      expect(world.maps[above]!.portals.map(portal => portal.to), above).toContain(below)
      expect(world.maps[below]!.portals.map(portal => portal.to), below).toContain(above)
    }
    for (const id of ['dungeon', 'crypt']) expect(world.maps[id]!.portals.map(portal => portal.to)).not.toContain(id === 'dungeon' ? 'crypt' : 'dungeon')
  })

  it.each(downs)('正式世界裡點 2×3 下樓口的 (%o) 走得下去', cell => {
    // 戶外世界的尋路把切換點當牆，只開點到的那一格；左上角那格的鄰格全是牆或切換點。
    const start = routeOf(foundry, landing('dungeon', 'foundry'), cell).filter(tile => !portalAt(foundry, tile)).at(-4)!
    const save = zoneFixture('warden', 'dungeon')
    const game = createGame({
      world: withOverland(huntWorld), monsterKinds: huntKinds, random: () => 0.999, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots,
      enhancement: enhancementData, quests, save: { ...save, player: { mapId: 'foundry', ...start } },
    })
    expect(game.dispatch({ type: 'move', to: cell })).toEqual({ ok: true })
    collectUntil(game, events => events.some(event => event.type === 'map-changed'), 3000)
    expect(game.snapshot()).toMatchObject({ mapId: 'crypt' })
  })

  it.each([...links, ...links.map(([above, below]) => [below, above] as const)])('從 %s 走上切換點到 %s', (from, to) => {
    // 取清單最後一格：2×3 下樓口左上角那格四周都是牆或切換點，beside 找不到起步格。
    const gate = huntWorld.maps[from]!.portals.filter(portal => portal.to === to).at(-1)!
    const save = zoneFixture('warden', 'dungeon')
    const game = createGame({
      world: huntWorld, monsterKinds: huntKinds, random: mulberry32(1), items, skills, classes: adventureClasses, weaponTypes, equipmentSlots,
      enhancement: enhancementData, quests, save: { ...save, player: { mapId: from, ...beside(huntWorld.maps[from]!, gate.at) } },
    })
    expect(game.dispatch({ type: 'move', to: gate.at })).toEqual({ ok: true })
    collectUntil(game, events => events.some(event => event.type === 'map-changed'), 3000)
    expect(game.snapshot()).toMatchObject({ mapId: to, player: gate.arrival })
  })

  it.each(floors)('%s 沒有走不到的孤島', id => {
    const map = world.maps[id]!
    expect(distancesFrom(map, [map.spawn]).size).toBe(walkableCount(map))
  })
})

describe('廢爐鍛坊的格局', () => {
  it('96×96，下樓口是靠著直牆的 2×3 六格，上樓口兩格寬', () => {
    expect([foundry.width, foundry.height]).toEqual([96, 96])
    const xs = [...new Set(downs.map(at => at.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(at => at.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(foundry.portals.filter(portal => portal.to === 'crypt').every(portal => portal.stairsDown)).toBe(true)
    expect(ups.map(at => [at.x - ups[0]!.x, at.y - ups[0]!.y])).toEqual([[0, 0], [1, 0]])
    for (const at of [...xs.map(x => ({ x, y: ys[0]! - 1 })), ...ups.map(up => ({ x: up.x, y: up.y - 1 }))]) {
      expect(terrainAt(foundry, at), at.x + ',' + at.y).toBe('building')
    }
    expect(downs[0]!.x).toBeLessThan(48)
    expect(downs[0]!.y).toBeGreaterThan(48)
    expect(ups[0]!.x).toBeGreaterThan(48)
    expect(ups[0]!.y).toBeLessThan(48)
  })

  it('下樓口大廳有佔 3×3 格的地標', () => {
    const blocks = foundry.terrain.flatMap((row, y) => row.flatMap((_, x) =>
      [0, 1, 2].every(j => [0, 1, 2].every(i => terrainAt(foundry, { x: x + i, y: y + j }) === 'ruin')) ? [{ x: x + 1, y: y + 1 }] : []))
    expect(blocks).toHaveLength(1)
    expect(Math.min(...downs.map(at => chebyshev(at, blocks[0]!)))).toBeLessThanOrEqual(5)
  })

  it('上樓口到下樓口約 130 步', () => {
    for (const up of ups) for (const down of downs) {
      expect(steps(foundry, up, down)).toBeGreaterThanOrEqual(125)
      expect(steps(foundry, up, down)).toBeLessThanOrEqual(140)
    }
  })

  it.each(lanes.map(([from, middle, to], index) => ({ index, from, middle, to })))('截斷第 $index 條走道仍到得了下樓口', ({ from, middle, to }) => {
    const cut = sealed(foundry, middle, 3.5)
    // 這一刀確實切斷了走道：兩端大廳要繞遠路。
    expect(steps(cut, from, to)).toBeGreaterThan(steps(foundry, from, to) + 5)
    expect(steps(cut, ups[0]!, downs[0]!)).toBeLessThanOrEqual(145)
  })

  it.each(deadEnds)('死路末端 ($tip.x, $tip.y) 回岔路口不超過 10 秒', ({ junction, middle, tip }) => {
    // 切掉中段就到不了末端，證明這是死路。
    expect(() => routeOf(sealed(foundry, middle, 3.5), junction, tip)).toThrow()
    // 正式冒險每格 240 毫秒。
    expect(steps(foundry, tip, junction) * 240).toBeLessThanOrEqual(10_000)
  })
})

const spawns = huntWorld.maps.foundry!.monsterSpawns
const brute = 'brown-mane-brute'
/** 生成點沒寫巡邏半徑時是兩格（見 `MonsterSpawn`）。 */
const patrol = (spawn: MonsterSpawn) => spawn.patrolRadius ?? 2
const reach = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.sightRange! + patrol(spawn)
const aggressive = spawns.filter(spawn => huntKinds[spawn.kind]!.behaviour === 'aggressive')
const packs = packsOf(spawns)

describe('廢爐鍛坊的怪物配置', () => {
  it('只放蠻妖、熔岩小鬼、熔渣蝙蝠、窯蜂與一隻陶甲，約 40 格一隻', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual([brute, 'hunt-clay-shell', 'kiln-wasp', 'magma-imp', 'slag-bat'])
    const perMonster = walkableCount(foundry) / foundry.monsterSpawns.length
    expect(perMonster).toBeGreaterThanOrEqual(36)
    expect(perMonster).toBeLessThanOrEqual(44)
  })

  it('褐鬃蠻妖、熔岩小鬼、熔渣蝙蝠與窯蜂不在其他樓層，地城的每一種一般怪在四層裡仍遇得到', () => {
    const kindsOf = (id: string) => new Set(world.maps[id]!.monsterSpawns.map(spawn => spawn.kind))
    for (const kind of [brute, 'magma-imp', 'slag-bat', 'kiln-wasp']) {
      for (const id of ['dungeon', 'crypt', 'vault']) expect(kindsOf(id).has(kind), id + ' ' + kind).toBe(false)
    }
    const zone = trainingZones.find(zone => zone.id === 'dungeon')!
    const living = new Set(floors.flatMap(id => [...kindsOf(id)]))
    expect([...zone.shallow, ...zone.deep].filter(kind => !living.has(kind))).toEqual([])
  })

  it('蠻妖 2、3 隻一群，其他零星單隻', () => {
    for (const pack of packs) {
      if (pack.some(spawn => spawn.kind === brute)) {
        expect(pack.every(spawn => spawn.kind === brute)).toBe(true)
        expect([2, 3]).toContain(pack.length)
      } else expect(pack, JSON.stringify(pack)).toHaveLength(1)
    }
  })

  it('蠻妖群的視野加巡邏範圍碰不到另一群，主動的散怪也碰不到蠻妖群', () => {
    for (const pack of packs.filter(pack => pack[0]!.kind === brute)) {
      for (const member of pack) {
        for (const other of spawns.filter(spawn => !pack.includes(spawn))) {
          expect(chebyshev(member.at, other.at), JSON.stringify([member.at, other.at])).toBeGreaterThan(reach(member) + patrol(other))
          if (aggressive.includes(other)) expect(chebyshev(member.at, other.at), JSON.stringify([other.at, member.at])).toBeGreaterThan(reach(other) + patrol(member))
        }
      }
    }
  })

  it('主動怪的視野加巡邏範圍碰不到上下樓口的落腳點', () => {
    for (const arrival of [landing('dungeon', 'foundry'), landing('crypt', 'foundry')]) {
      for (const spawn of aggressive) expect(chebyshev(spawn.at, arrival), JSON.stringify([spawn.at, arrival])).toBeGreaterThan(reach(spawn))
    }
  })

  it('陶甲獨佔一條死路末端，不在任一入口到出口的最短路上', () => {
    const at = spawnOf('foundry', 'hunt-clay-shell')
    const end = deadEnds.find(({ tip }) => chebyshev(tip, at) <= 1)!
    expect(end).toBeDefined()
    // 從岔路口封住整條死路，裡面只有陶甲。
    const mouth = routeOf(foundry, end.junction, end.tip)[6]!
    const reached = distancesFrom(sealed(foundry, mouth, 3.5), [ups[0]!])
    expect(spawns.filter(spawn => !reached.has(spawn.at.x + ',' + spawn.at.y))).toEqual([expect.objectContaining({ at })])
    for (const other of spawns) if (other.at !== at) expect(chebyshev(other.at, at)).toBeGreaterThan(reach(other))
    for (const entrance of [landing('dungeon', 'foundry'), landing('crypt', 'foundry')]) {
      expect(isWalkable(foundry, entrance) && !portalAt(foundry, entrance)).toBe(true)
      for (const exit of foundry.portals.map(portal => portal.at)) {
        expect(steps(foundry, entrance, at) + steps(foundry, at, exit)).toBeGreaterThan(steps(foundry, entrance, exit))
      }
    }
  })
})
