import type { Portal } from './map'
import { connectionsFrom } from './overland'
import type { World } from './world'

/** 角色離下樓口任一格這麼近（切比雪夫距離）且視線沒被牆擋住，就算找到。 */
export const stairsSightRange = 8

/** mapId 地圖上的這個切換點可不可以讓玩家知道：下樓口要先找到過，其他一律可以。 */
export const isRevealed = (portal: Portal, foundStairs: readonly string[], mapId: string) => !portal.stairsDown || foundStairs.includes(mapId)

/** 小地圖與世界地圖共用：mapId 地圖上可以標示的出口。 */
export function revealedConnections(world: World, foundStairs: readonly string[], mapId: string) {
  return connectionsFrom(world, mapId).filter(portal => isRevealed(portal, foundStairs, mapId))
}

/** 存檔裡「找到過下樓口」的地圖清單：丟掉資料表沒有下樓口的 id，重複的只留一個。 */
export function restoreFoundStairs(world: World, saved: readonly string[] = []): readonly string[] {
  return [...new Set(saved)].filter(id => world.maps[id]?.portals.some(portal => portal.stairsDown))
}
