import type { Tile } from '../core/map'
import type { MapId, World } from '../core/world'
import { localZoneAt } from '../core/zones'

/** 同一張地圖跨越多個練功區時，優先顯示所在地區的名稱。 */
export function placeLabel(world: World, mapId: MapId, zoneName?: string) {
  const map = world.maps[mapId]
  const split = world.zones.filter(zone => zone.maps.some(entry => entry.mapId === mapId)).length > 1
  const name = map?.settlement?.name ?? (split ? zoneName : undefined) ?? map?.name ?? mapId
  const detail = split ? map?.name : zoneName
  return { name, detail: detail && !name.includes(detail) ? '· ' + detail : '' }
}

/** 角色存檔和歸途戒指記點皆為地圖內座標。 */
export function savedPlace(world: World, point: Tile & { readonly mapId: MapId }) {
  const { mapId, x, y } = point
  const zone = localZoneAt(world, mapId, point)
  return `${placeLabel(world, mapId, zone?.name).name} (${x}, ${y})`
}
