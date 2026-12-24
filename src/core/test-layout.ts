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
import type { GameMap, MonsterSpawn, Tile } from './map'
import { mulberry32 } from './random'
import { chebyshev } from './sight'
import { routeOf } from './test-places'
import type { MapId } from './world'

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
