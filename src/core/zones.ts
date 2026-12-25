import type { DeathGrade } from '../data/death'
import type { TrainingZone } from '../data/zones'
import { inRect, inSafeZone, isWalkable, portalAt, tileOf, type Point, type Settlement, type Tile } from './map'
import { physicalMap, regionAt, toLocal, toWorld } from './overland'
import { mapOf, type MapId, type World } from './world'

/** 據點加上它所在的地圖 id。 */
export interface SettlementRef extends Settlement {
  readonly mapId: MapId
}

/** 世界裡的據點，依地圖在世界資料裡的順序；第一個是新遊戲的據點。 */
export function settlementsOf(world: World): readonly SettlementRef[] {
  return Object.entries(world.maps).flatMap(([mapId, map]) => (map.settlement ? [{ ...map.settlement, mapId }] : []))
}

/** 第一個據點：新遊戲一開始就算到訪，位置在資料裡對不上時也回到它的出生點。checkWorld 保證世界至少有一個據點。 */
export function firstSettlement(world: World): SettlementRef {
  const [first] = settlementsOf(world)
  if (!first) throw new Error('世界沒有據點')
  return first
}

/** 連續戶外世界的存檔仍用當地格。遇到地形變動、NPC、門或越界時，在原區域依距離、y、x 找落腳格。 */
export function resumeTile(world: World, mapId: MapId, saved: Tile): Tile | undefined {
  const map = physicalMap(world, mapId)
  const at = toWorld(world, mapId, { x: saved.x, y: saved.y })
  if (!world.overland) return isWalkable(map, at) ? at : undefined
  const legal = (p: Tile) => isWalkable(map, p) && regionAt(world, mapId, p) === mapId
    && !portalAt(map, p) && !map.npcs.some(n => n.at.x === p.x && n.at.y === p.y)
  if (legal(at)) return at
  let best: Tile | undefined
  let nearest = Infinity
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const distance = (at.x - x) ** 2 + (at.y - y) ** 2
      if (distance >= nearest || !legal({ x, y })) continue
      nearest = distance
      best = { x, y }
    }
  }
  return best
}

/** 開局在起點出生；找不到可恢復的地圖或位置時回第一個據點。 */
export function openingPlace(world: World, saved?: { readonly mapId: MapId; readonly x: number; readonly y: number }): { readonly mapId: MapId; readonly at: Tile } {
  if (!saved) return { mapId: world.start, at: physicalMap(world, world.start).spawn }
  if (Object.hasOwn(world.maps, saved.mapId)) {
    const at = resumeTile(world, saved.mapId, saved)
    if (at) return { mapId: saved.mapId, at }
  }
  const home = firstSettlement(world)
  return { mapId: home.mapId, at: physicalMap(world, home.mapId).spawn }
}

/** 區的一般怪物種類（淺處加深處），不含首領與溫馴生物。 */
export function zoneMonsters(zone: Pick<TrainingZone, 'shallow' | 'deep'>): readonly string[] {
  return [...zone.shallow, ...zone.deep]
}

/** 多張圖的練功區裡，只有不在戶外、也不切區域矩形的才是一層層往下走的樓層（地城、礦坑）；戶外的多張圖是並排的獵場。 */
export function isFloorZone(world: World, zone: TrainingZone): boolean {
  return zone.maps.length > 1 && zone.maps.every(({ mapId, rect }) => !rect && !world.outdoors?.[mapId])
}

/**
 * 某張地圖某個位置所在的練功區；據點地圖沒有區。共用地圖以區域矩形判定，矩形沒蓋到的格子歸這張地圖上第一個列它的區。
 */
export function localZoneAt(world: World, mapId: MapId, point: Point): TrainingZone | undefined {
  const tile = tileOf(point)
  const here = world.zones.filter(zone => zone.maps.some(entry => entry.mapId === mapId))
  const covering = here.find(zone => zone.maps.some(entry => entry.mapId === mapId && (entry.rect === undefined || inRect(entry.rect, tile))))
  return covering ?? here[0]
}

/** 模擬使用物理座標。 */
export function zoneAt(world: World, mapId: MapId, point: Point): TrainingZone | undefined {
  return localZoneAt(world, mapId, toLocal(world, mapId, tileOf(point)))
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
  if (inSafeZone(physicalMap(world, mapId), point)) return 'safe'
  return zoneAt(world, mapId, point)?.deathGrade ?? 'normal'
}
