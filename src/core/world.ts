import type { DeathRules } from '../data/death'
import type { MonsterKinds } from '../data/monsters'
import { isWalkable, portalAt, type GameMap, type Tile } from './map'

/** 地圖的識別名稱（World.maps 的鍵）。 */
export type MapId = string

/** 整個遊戲世界：所有地圖，加上新遊戲的起點與回城、重生的目的地（城鎮）。 */
export interface World {
  readonly maps: Readonly<Record<MapId, GameMap>>
  /** 新遊戲開始的地圖。 */
  readonly start: MapId
  /** 回城卷軸與死亡重生送到這張地圖的出生點。 */
  readonly town: MapId
}

export function mapOf(world: World, id: MapId): GameMap {
  const map = world.maps[id]
  if (!map) throw new Error(`世界沒有這張地圖：${id}`)
  return map
}

/** 開局的位置：新遊戲在起點地圖的出生點；存檔的地圖或位置在資料裡對不上（改版、被竄改）就回到城鎮出生點。 */
export function openingPlace(world: World, saved?: { readonly mapId: MapId; readonly x: number; readonly y: number }): { readonly mapId: MapId; readonly at: Tile } {
  if (!saved) return { mapId: world.start, at: mapOf(world, world.start).spawn }
  const map = world.maps[saved.mapId]
  if (map && isWalkable(map, saved)) return { mapId: saved.mapId, at: { x: saved.x, y: saved.y } }
  return { mapId: world.town, at: mapOf(world, world.town).spawn }
}

/** 世界資料的一致性檢查；引用不存在的地圖、落腳點走不到或本身是切換點、死亡分級不在規則表裡、生成點引用未知怪物種類都視為資料錯誤。 */
export function checkWorld(world: World, kinds: MonsterKinds, death: Pick<DeathRules, 'grades'>): void {
  for (const id of [world.start, world.town]) mapOf(world, id)
  for (const [id, map] of Object.entries(world.maps)) {
    if (!Object.hasOwn(death.grades, map.deathGrade)) throw new Error(`${id} 的死亡分級不合法：${map.deathGrade}`)
    for (const { kind } of map.monsterSpawns) if (!kinds[kind]) throw new Error(`未知的怪物種類：${kind}`)
    for (const portal of map.portals) {
      const target = world.maps[portal.to]
      if (!target) throw new Error(`${id} 的場景切換點通往不存在的地圖：${portal.to}`)
      if (!isWalkable(target, portal.arrival)) throw new Error(`${id} 通往 ${portal.to} 的落腳點走不到：(${portal.arrival.x}, ${portal.arrival.y})`)
      if (portalAt(target, portal.arrival)) throw new Error(`${id} 通往 ${portal.to} 的落腳點本身是場景切換點：(${portal.arrival.x}, ${portal.arrival.y})`)
    }
  }
}
