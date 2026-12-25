import type { TrainingZone } from '../data/zones'
import type { GameMap, Tile } from './map'

/** 地圖的識別名稱（World.maps 的鍵）。 */
export type MapId = string

/**
 * 整個遊戲世界：所有地圖、練功區表（等級段、據點綁定、死亡分級的單一來源），加上新遊戲開始的地圖。
 * 據點由有 settlement 欄位的地圖推導，第一個據點是新遊戲到訪的據點，也是位置對不上時載入的落點（見 zones.ts）。
 */
export interface World {
  readonly overland?: import('./overland').Overland
  readonly maps: Readonly<Record<MapId, GameMap>>
  /** 連成一片戶外的地圖，值是它左上角在大陸上的格子；彼此以成對的場景切換點相接（見 world-check.ts）。 */
  readonly outdoors?: Readonly<Record<MapId, Tile>>
  /** 新遊戲開始的地圖；資料裡就是第一個據點的地圖。 */
  readonly start: MapId
  readonly zones: readonly TrainingZone[]
}

export function mapOf(world: World, id: MapId): GameMap {
  const map = world.maps[id]
  if (!map) throw new Error(`世界沒有這張地圖：${id}`)
  return map
}
