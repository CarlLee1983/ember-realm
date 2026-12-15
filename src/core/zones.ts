import type { DeathGrade } from '../data/death'
import { teleportRules } from '../data/teleport'
import type { TrainingZone } from '../data/zones'
import { inRect, inSafeZone, isWalkable, tileOf, type Point, type Settlement, type Tile } from './map'
import { mapOf, type MapId, type World } from './world'

/** 據點加上它所在的地圖 id。 */
export interface SettlementRef extends Settlement {
  readonly mapId: MapId
}

/** 世界裡的據點，依地圖在世界資料裡的順序；第一個是新遊戲的據點。 */
export function settlementsOf(world: World): readonly SettlementRef[] {
  return Object.entries(world.maps).flatMap(([mapId, map]) => (map.settlement ? [{ ...map.settlement, mapId }] : []))
}

/** 據點加上去那裡的傳送費（依據點順序查 teleportRules.fees）；據點多於價格表就是資料錯誤。 */
export function settlementsWithFee(world: World): readonly (SettlementRef & { readonly fee: number })[] {
  return settlementsOf(world).map((settlement, index) => {
    const fee = teleportRules.fees[index]
    if (fee === undefined) throw new Error(`傳送費表沒有第 ${index + 1} 個據點（${settlement.id}）的價格`)
    return { ...settlement, fee }
  })
}

/** 第一個據點：新遊戲一開始就算到訪，位置在資料裡對不上時也回到它的出生點。checkWorld 保證世界至少有一個據點。 */
export function firstSettlement(world: World): SettlementRef {
  const [first] = settlementsOf(world)
  if (!first) throw new Error('世界沒有據點')
  return first
}

/** 開局的位置：新遊戲在起點地圖的出生點；存檔的地圖或位置在資料裡對不上（改版、被竄改）就回到第一個據點的出生點。 */
export function openingPlace(world: World, saved?: { readonly mapId: MapId; readonly x: number; readonly y: number }): { readonly mapId: MapId; readonly at: Tile } {
  if (!saved) return { mapId: world.start, at: mapOf(world, world.start).spawn }
  const map = world.maps[saved.mapId]
  if (map && isWalkable(map, saved)) return { mapId: saved.mapId, at: { x: saved.x, y: saved.y } }
  const home = firstSettlement(world)
  return { mapId: home.mapId, at: mapOf(world, home.mapId).spawn }
}

/** 區的一般怪物種類（淺處加深處），不含首領與溫馴生物。 */
export function zoneMonsters(zone: Pick<TrainingZone, 'shallow' | 'deep'>): readonly string[] {
  return [...zone.shallow, ...zone.deep]
}

/**
 * 某張地圖某個位置所在的練功區；據點地圖沒有區。共用地圖以區域矩形判定，矩形沒蓋到的格子歸這張地圖上第一個列它的區。
 */
export function zoneAt(world: World, mapId: MapId, point: Point): TrainingZone | undefined {
  const tile = tileOf(point)
  const here = world.zones.filter(zone => zone.maps.some(entry => entry.mapId === mapId))
  const covering = here.find(zone => zone.maps.some(entry => entry.mapId === mapId && (entry.rect === undefined || inRect(entry.rect, tile))))
  return covering ?? here[0]
}

/** 某張地圖某個位置綁定的據點：據點地圖就是自己，其餘由所在區的據點決定。 */
export function boundSettlement(world: World, mapId: MapId, point: Point): SettlementRef {
  const id = mapOf(world, mapId).settlement?.id ?? zoneAt(world, mapId, point)?.settlement
  const found = settlementsOf(world).find(settlement => settlement.id === id)
  if (!found) throw new Error(`地圖 ${mapId} 沒有綁定的據點`)
  return found
}

/** 死亡當下的分級：站在安全區矩形內一律安全，否則取所在區的分級；不在任何區的地圖是一般區。 */
export function deathGradeAt(world: World, mapId: MapId, point: Point): DeathGrade {
  if (inSafeZone(mapOf(world, mapId), point)) return 'safe'
  return zoneAt(world, mapId, point)?.deathGrade ?? 'normal'
}
