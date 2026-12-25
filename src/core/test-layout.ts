import { adventureClasses } from '../adventure'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { huntKinds, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { zoneFixture } from './balance-fixture'
import { createGame } from './game'
import { isWalkable, portalAt, terrainAt, type GameMap, type MonsterSpawn, type Rect, type Tile } from './map'
import { withOverland } from './overland'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { routeOf } from './test-places'
import { collectUntil } from './test-support'
import type { MapId } from './world'
import { distancesFrom, key } from './world-paths'

// 樓層格局驗收共用的量法與進場方式。

/** 走路步數。 */
export const steps = (map: GameMap, from: Tile, to: Tile) => routeOf(map, from, to).length - 1

/** 把 shut 選中的格子填成牆。 */
export const walled = (map: GameMap, shut: (tile: Tile) => boolean): GameMap =>
  ({ ...map, terrain: map.terrain.map((row, y) => row.map((terrain, x) => shut({ x, y }) ? 'building' : terrain)) })

/** 把圓心周圍的格子都填成牆，半徑足以截斷寬 4 的走道。 */
export const sealed = (map: GameMap, centre: Tile) => walled(map, tile => Math.hypot(tile.x - centre.x, tile.y - centre.y) <= 3.5)

/** 站定的怪不巡邏；其餘生成點沒寫巡邏半徑時是兩格（見 `MonsterSpawn`）。 */
export const patrol = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.idlePatrol === false ? 0 : spawn.patrolRadius ?? 2
/** 視野加巡邏範圍。 */
export const reach = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.sightRange! + patrol(spawn)
export const aggressive = (spawn: MonsterSpawn) => huntKinds[spawn.kind]!.behaviour === 'aggressive'

/** 碰得到彼此的組合：群員的視野加巡邏範圍碰到群外的巡邏範圍，或群外主動怪碰到群員。 */
export const crowding = (spawns: readonly MonsterSpawn[], pack: readonly MonsterSpawn[]) =>
  pack.flatMap(member => spawns.filter(other => !pack.includes(other) && (
    chebyshev(member.at, other.at) <= reach(member) + patrol(other) ||
    (aggressive(other) && chebyshev(member.at, other.at) <= reach(other) + patrol(member))
  )).map(other => ({ member, other })))

/** 用正式資料進場：一個通用進場角色站在 mapId 的 at。 */
export function gameAt(mapId: MapId, at: Tile, { world = huntWorld, random = mulberry32(1), hitReactions = false, idlePatrol = false } = {}) {
  const save = zoneFixture('warden', 'dungeon')
  return createGame({
    world, monsterKinds: huntKinds, random, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots,
    enhancement: enhancementData, quests, hitReactions, idlePatrol, save: { ...save, player: { mapId, ...at } },
  })
}

/** 左上角 (x, y)、寬 width 高 height 的矩形。 */
export const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height })
export const cellsOf = ({ x, y, width, height }: Rect): Tile[] =>
  Array.from({ length: width * height }, (_, i) => ({ x: x + i % width, y: y + Math.floor(i / width) }))
export const walkableIn = (map: GameMap, area: Rect) => cellsOf(area).filter(tile => isWalkable(map, tile))

/** 佔 3×3 格的廢牆地標，回傳各自的中心格。 */
export const largeLandmarks = (map: GameMap): Tile[] =>
  cellsOf(rect(0, 0, map.width, map.height))
    .filter(({ x, y }) => cellsOf(rect(x, y, 3, 3)).every(tile => terrainAt(map, tile) === 'ruin'))
    .map(({ x, y }) => ({ x: x + 1, y: y + 1 }))

/** 死路的岔路口、末端與中段。 */
export interface DeadEnd { readonly junction: Tile; readonly middle: Tile; readonly tip: Tile }

/** cutOff：切掉中段就到不了末端（證明是死路）；backMs：從末端走回岔路口的時間，正式冒險每格 240 毫秒。 */
export const measureDeadEnd = (map: GameMap, { junction, middle, tip }: DeadEnd) => ({
  cutOff: !distancesFrom(sealed(map, middle), [junction]).has(key(tip)),
  backMs: steps(map, tip, junction) * 240,
})

/**
 * 檢查 at 是否獨佔一條死路末端。mouthAt 是從岔路口往末端走幾步當作死路口。
 * lost：封住死路口後走不到的生成點；touching：視野加巡邏範圍碰得到死路任一格的其他生成點；
 * shortcuts：經過 at 不比直接走遠的入口與出口（代表 at 在最短路上）。
 */
export function checkLair(map: GameMap, spawns: readonly MonsterSpawn[], at: Tile, { junction, tip }: DeadEnd, mouthAt: number, entrances: readonly Tile[]) {
  const mouth = routeOf(map, junction, tip)[mouthAt]!
  const reached = distancesFrom(sealed(map, mouth), [entrances[0]!])
  // 死路範圍從死路口到末端（離末端的步數不超過死路口）；岔路口大廳不算。
  const fromTip = distancesFrom(map, [tip])
  const inside = cellsOf(rect(0, 0, map.width, map.height)).filter(tile => (fromTip.get(key(tile)) ?? Infinity) <= fromTip.get(key(mouth))!)
  const others = spawns.filter(other => key(other.at) !== key(at))
  return {
    lost: spawns.filter(spawn => !reached.has(key(spawn.at))),
    touching: others.flatMap(other => inside.filter(tile => chebyshev(other.at, tile) <= reach(other)).map(tile => ({ other: other.at, tile }))),
    shortcuts: entrances.flatMap(entrance => map.portals.map(portal => portal.at)
      .filter(exit => steps(map, entrance, at) + steps(map, at, exit) <= steps(map, entrance, exit))
      .map(exit => ({ entrance, exit }))),
  }
}

/** 在戶外世界裡從通往 cell 的路上倒數第幾格點下樓口，回傳指令結果與抵達的地圖。 */
export function clickStairs(mapId: MapId, map: GameMap, from: Tile, cell: Tile) {
  // 戶外世界的尋路把切換點當牆，只開點到的那一格；左上角那格的鄰格全是牆或切換點。
  const start = routeOf(map, from, cell).filter(tile => !portalAt(map, tile)).at(-4)!
  const game = gameAt(mapId, start, { world: withOverland(huntWorld), random: () => 0.999 })
  const result = game.dispatch({ type: 'move', to: cell })
  collectUntil(game, events => events.some(event => event.type === 'map-changed'), 3000)
  return { result, mapId: game.snapshot().mapId }
}
