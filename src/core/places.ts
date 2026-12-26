import { physicalMap, regionAt } from './overland'
import { emit, type Session } from './session'
import { canSee } from './sight'
import { stairsSightRange } from './stairs'
import { boundSettlement, zoneAt } from './zones'

/** 玩家站的地圖是還沒到訪的據點：加進到訪清單，發「發現據點」與存檔事件。傳送抵達與走進都走這裡。 */
export function discoverSettlement(s: Session) {
  const { settlement } = s.map
  if (!settlement || s.visited.includes(settlement.id)) return
  s.visited = [...s.visited, settlement.id]
  emit(s, { type: 'settlement-discovered', settlementId: settlement.id, name: settlement.name })
  emit(s, { type: 'save-due' })
}

/** 這張地圖的下樓口還沒找到過、而任一下樓口格看得見且夠近：記下這張地圖，發「找到下樓口」與存檔事件。 */
export function discoverStairs(s: Session) {
  if (s.foundStairs.includes(s.mapId)) return
  const stairs = s.map.portals.find(portal => portal.stairsDown && canSee(s.map, s.player.position, portal.at, stairsSightRange))
  if (!stairs) return
  s.foundStairs = [...s.foundStairs, s.mapId]
  emit(s, {
    type: 'stairs-found',
    mapId: s.mapId,
    to: stairs.to,
    name: physicalMap(s.world, stairs.to).name,
    ...(stairs.stairsDirection ? { direction: stairs.stairsDirection } : {}),
  })
  emit(s, { type: 'save-due' })
}

/** 玩家所在的區換了（換地圖或在共用地圖上跨過區域邊界）：更新目前所在區，進入區時發「區進入」事件；進據點地圖算離開區，不發事件。 */
export function syncZone(s: Session) {
  const idHere = regionAt(s.world, s.mapId, s.player.position)
  if (idHere !== s.mapId) {
    // 只切換區域資訊；地形、尋路、生成點編號與戰鬥都由同一個空間持有。
    s.mapId = idHere
    s.map = physicalMap(s.world, idHere)
    discoverSettlement(s)
  }
  const zone = zoneAt(s.world, s.mapId, s.player.position)
  const id = s.map.settlement ? null : (zone?.id ?? null)
  if (id === s.zoneId) return
  s.zoneId = id
  if (zone && id !== null) emit(s, { type: 'zone-entered', zoneId: zone.id, name: zone.name, from: zone.levels.from, to: zone.levels.to })
}

/** 玩家目前位置綁定的據點（回城與死亡重生的去處）。 */
export function homeOf(s: Session) {
  return boundSettlement(s.world, s.mapId, s.player.position)
}
