import { describe, expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { huntKinds, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { crowdSkeletons } from '../data/monsters-wildlife'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { createGame } from './game'
import { isWalkable, portalAt, terrainAt, type GameMap, type MonsterSpawn, type Tile } from './map'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { gateTo, landing, packsOf, routeOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 地城 1F 的格局驗收：一條主路加兩側迷宮。位置從地圖資料查；死路沒有資料可查，用白模走道的端點座標。
const floor = world.maps.dungeon!
const exits = (to: string) => floor.portals.filter(portal => portal.to === to).map(portal => portal.at)
const norths = exits('field')
const souths = exits('ferry')
const downs = exits('foundry')
const tiles: readonly Tile[] = floor.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y }))).filter(tile => isWalkable(floor, tile))
const road = tiles.filter(tile => terrainAt(floor, tile) === 'road')
/** 主路寬 6：中間兩格道路，左右各兩格。 */
const mainRoad = tiles.filter(tile => road.some(other => chebyshev(other, tile) <= 2))
const steps = (from: Tile, to: Tile) => routeOf(floor, from, to).length - 1

const key = ({ x, y }: Tile) => x + ',' + y
const spawns = huntWorld.maps.dungeon!.monsterSpawns
const behaviourOf = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.behaviour
/** 站定的怪不巡邏；其餘沒寫半徑時是兩格（見 `MonsterSpawn`）。 */
const patrol = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.idlePatrol === false ? 0 : spawn.patrolRadius ?? 2
const reach = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.sightRange! + patrol(spawn)
const aggressive = spawns.filter(spawn => behaviourOf(spawn) === 'aggressive')
const packs = packsOf(floor.monsterSpawns)
const skeletonPacks = packs.filter(pack => crowdSkeletons.includes(pack[0]!.kind))
const halls = skeletonPacks.filter(pack => pack.length >= 5)
const stragglers = floor.monsterSpawns.filter(spawn => !crowdSkeletons.includes(spawn.kind))
const passiveKinds = ['bellows-tick', 'chain-rat', 'grate-lurker', 'lock-jaw', 'tile-slime']

/** 死路的岔路口與末端。 */
const deadEnds = {
  marten: { kind: 'hunt-thorn-marten', junction: { x: 12, y: 27 }, tip: { x: 16, y: 37 } },
  swordsman: { kind: 'hunt-bone-swordsman', junction: { x: 21, y: 84 }, tip: { x: 37, y: 76 } },
}

/** 把圓心周圍的格子都填成牆。 */
function sealed(map: GameMap, centre: Tile, radius: number): GameMap {
  return { ...map, terrain: map.terrain.map((row, y) => row.map((terrain, x) => Math.hypot(x - centre.x, y - centre.y) <= radius ? 'building' : terrain)) }
}

describe('地城 1F 的格局', () => {
  it('96×96，南北兩端各兩格並排的出口，下樓口是靠著直牆的 2×3 六格', () => {
    expect([floor.width, floor.height]).toEqual([96, 96])
    for (const [cells, y] of [[norths, 0], [souths, 95]] as const) {
      expect(cells.map(at => [at.x - cells[0]!.x, at.y])).toEqual([[0, y], [1, y]])
    }
    const xs = [...new Set(downs.map(at => at.x))].sort((a, b) => a - b)
    const ys = [...new Set(downs.map(at => at.y))].sort((a, b) => a - b)
    expect([downs.length, xs.length, ys.length]).toEqual([6, 2, 3])
    expect([xs[1]! - xs[0]!, ys[2]! - ys[0]!]).toEqual([1, 2])
    expect(floor.portals.filter(portal => portal.to === 'foundry').every(portal => portal.stairsDown)).toBe(true)
    for (const x of [xs[0]! - 1, ...xs, xs[1]! + 1]) expect(terrainAt(floor, { x, y: ys[0]! - 1 }), String(x)).toBe('building')
    // 東側中段。
    expect(downs[0]!.x).toBeGreaterThan(48)
    expect(downs[0]!.y).toBeGreaterThan(24)
    expect(downs[0]!.y).toBeLessThan(72)
  })

  it('北口到南口約 95 步、北口到下樓口約 127 步', () => {
    const entry = landing('field', 'dungeon')
    const south = steps(entry, gateTo('dungeon', 'ferry').at)
    const down = steps(entry, landing('foundry', 'dungeon'))
    expect(south).toBeGreaterThanOrEqual(90)
    expect(south).toBeLessThanOrEqual(100)
    expect(down).toBeGreaterThanOrEqual(120)
    expect(down).toBeLessThanOrEqual(134)
  })

  it('沒有走不到的孤島', () => {
    expect(distancesFrom(floor, [floor.spawn]).size).toBe(tiles.length)
  })

  it('野外、餘燼渡與廢爐鍛坊的切換點都落在出口旁', () => {
    for (const [from, cells] of [['field', norths], ['ferry', souths], ['foundry', downs]] as const) {
      for (const portal of world.maps[from]!.portals.filter(portal => portal.to === 'dungeon')) {
        expect(isWalkable(floor, portal.arrival) && !portalAt(floor, portal.arrival), from).toBe(true)
        expect(Math.min(...cells.map(at => chebyshev(at, portal.arrival))), from).toBe(1)
      }
    }
  })
})

describe('地城 1F 的怪物配置', () => {
  it('約 79 隻：8 個大廳各一群 5 到 7 隻骷髏，其中 1、2 隻弓手', () => {
    expect(floor.monsterSpawns.length).toBeGreaterThanOrEqual(72)
    expect(floor.monsterSpawns.length).toBeLessThanOrEqual(86)
    expect(halls).toHaveLength(8)
    for (const pack of halls) {
      expect(pack.every(spawn => crowdSkeletons.includes(spawn.kind))).toBe(true)
      expect(pack.length).toBeLessThanOrEqual(7)
      const bows = pack.filter(spawn => spawn.kind === 'bow-skeleton').length
      expect(bows).toBeGreaterThanOrEqual(1)
      expect(bows).toBeLessThanOrEqual(2)
    }
  })

  it('弓手守在大廳邊緣：離大廳中心比近戰骷髏的平均距離遠', () => {
    for (const pack of halls) {
      const xs = pack.map(spawn => spawn.at.x)
      const ys = pack.map(spawn => spawn.at.y)
      const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
      const gap = ({ at }: MonsterSpawn) => Math.hypot(at.x - centre.x, at.y - centre.y)
      const melee = pack.filter(spawn => spawn.kind !== 'bow-skeleton')
      const mean = melee.reduce((sum, spawn) => sum + gap(spawn), 0) / melee.length
      for (const bow of pack.filter(spawn => spawn.kind === 'bow-skeleton')) expect(gap(bow), key(bow.at)).toBeGreaterThan(mean)
    }
  })

  it('離主路越遠的大廳越多隻，最近的 5 隻、最深的 7 隻', () => {
    const distances = distancesFrom(floor, road)
    const depth = (pack: readonly MonsterSpawn[]) => Math.min(...pack.map(spawn => distances.get(key(spawn.at))!))
    const sizes = [...halls].sort((a, b) => depth(a) - depth(b)).map(pack => pack.length)
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
    expect([sizes[0], sizes.at(-1)]).toEqual([5, 7])
  })

  it('死路末端的骷髏小群 2、3 隻一群，合計約 6 隻', () => {
    const small = skeletonPacks.filter(pack => pack.length < 5)
    for (const pack of small) expect([2, 3]).toContain(pack.length)
    const total = small.flat().length
    expect(total).toBeGreaterThanOrEqual(5)
    expect(total).toBeLessThanOrEqual(7)
  })

  it('走道與主路邊約 25 隻不主動攻擊的怪，零星單隻', () => {
    expect(stragglers.length).toBeGreaterThanOrEqual(23)
    expect(stragglers.length).toBeLessThanOrEqual(28)
    expect([...new Set(stragglers.map(spawn => spawn.kind))].sort()).toEqual(passiveKinds)
    for (const spawn of stragglers) {
      expect(behaviourOf(spawn)).toBe('passive')
      expect(packs.find(pack => pack.includes(spawn)), key(spawn.at)).toHaveLength(1)
    }
  })

  it('主動怪的視野加巡邏範圍碰不到主路上任何一格', () => {
    expect(road.length).toBeGreaterThan(150)
    for (const spawn of aggressive) {
      expect(Math.min(...mainRoad.map(tile => chebyshev(tile, spawn.at))), key(spawn.at)).toBeGreaterThan(reach(spawn))
    }
  })

  it('主動怪的視野加巡邏範圍碰不到下樓口大廳、各出口與落腳點', () => {
    const landings = floor.portals.flatMap(portal => world.maps[portal.to]!.portals.filter(back => back.to === 'dungeon').map(back => back.arrival))
    for (const tile of [...floor.portals.map(portal => portal.at), ...landings]) {
      for (const spawn of aggressive) expect(chebyshev(spawn.at, tile), key(spawn.at) + ' ' + key(tile)).toBeGreaterThan(reach(spawn))
    }
    // 下樓口大廳的半徑約 5 格。
    for (const spawn of aggressive) {
      expect(Math.min(...downs.map(at => chebyshev(at, spawn.at))), key(spawn.at)).toBeGreaterThan(5)
    }
  })

  it('每一群的視野加巡邏範圍碰不到另一群，也碰不到零星的散怪', () => {
    for (const pack of skeletonPacks) {
      for (const member of pack) {
        for (const other of spawns.filter(spawn => !pack.includes(spawn))) {
          expect(chebyshev(member.at, other.at), key(member.at) + ' ' + key(other.at)).toBeGreaterThan(reach(member) + patrol(other))
        }
      }
    }
  })

  it.each(Object.entries(deadEnds))('獵物的死路 %s 裡沒有別的怪', (_, { kind, junction, tip }) => {
    const at = spawnOf('dungeon', kind)
    expect(chebyshev(at, tip)).toBeLessThanOrEqual(1)
    // 從岔路口封住整條死路，裡面只有獵物。
    const mouth = routeOf(floor, junction, tip)[6]!
    const reached = distancesFrom(sealed(floor, mouth, 3.5), [floor.spawn])
    expect(reached.has(key(tip))).toBe(false)
    expect(spawns.filter(spawn => !reached.has(key(spawn.at))).map(spawn => spawn.at)).toEqual([at])
    for (const other of spawns) if (other.at !== at) expect(chebyshev(other.at, at), key(other.at)).toBeGreaterThan(reach(other))
  })

  it('刺貂離北口比骷髏劍士近，兩隻都算淺處', () => {
    const entry = landing('field', 'dungeon')
    expect(steps(entry, spawnOf('dungeon', 'hunt-thorn-marten'))).toBeLessThan(steps(entry, spawnOf('dungeon', 'hunt-bone-swordsman')))
    const zone = huntWorld.zones.find(zone => zone.id === 'dungeon')!
    expect(zone.shallow).toEqual(expect.arrayContaining(['hunt-thorn-marten', 'hunt-bone-swordsman']))
  })
})

const fixture = zoneFixture('warden', 'dungeon')

it.each([1, 2, 3, 4, 5, 6, 7, 8])('種子 %i：沿主路從北口走到南口、再走回北口，沒有怪轉為追擊', seed => {
  const entry = landing('field', 'dungeon')
  const turn = landing('ferry', 'dungeon')
  const game = createGame({
    world: huntWorld, random: mulberry32(seed), monsterKinds: huntKinds, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots,
    enhancement: enhancementData, quests, hitReactions: true, idlePatrol: true,
    save: { ...fixture, player: { mapId: 'dungeon', ...entry } },
  })
  // 各種子出發前停留的時間不同，巡邏中的怪走到的位置也就不同。
  game.advance((seed - 1) * 4000)
  for (const goal of [turn, entry]) {
    expect(game.dispatch({ type: 'move', to: goal })).toEqual({ ok: true })
    for (let elapsed = 0; elapsed < 60_000; elapsed += 250) {
      game.advance(250)
      const { monsters, player } = game.snapshot()
      expect(monsters.filter(monster => monster.mode === 'aggro')).toEqual([])
      if (player.x === goal.x && player.y === goal.y) break
    }
    expect(game.snapshot()).toMatchObject({ mapId: 'dungeon', player: goal })
  }
}, 30_000)
