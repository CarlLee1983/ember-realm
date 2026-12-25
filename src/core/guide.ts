import { tileOf, type Point, type Tile } from './map'
import { sameSpace, toLocal, toWorld } from './overland'
import { findRoute, type Route, type RouteLeg, type RouteQuery } from './route'
import type { MapId, World } from './world'

/** 引路的人；at 是模擬座標（快照的玩家位置）。 */
export interface Traveller {
  readonly mapId: MapId
  readonly at: Point
  readonly level: number
  readonly foundStairs: readonly string[]
}

export interface Guide extends Pick<Route, 'crossed'> {
  /** 這一站要走的格子（模擬座標），不含起點；要換場景時最後一格是那個切換點。 */
  readonly tiles: readonly Tile[]
  /** 整段路依序經過的地圖，含起點那張。 */
  readonly maps: readonly MapId[]
  /** 第一個換場景的切換點；不必換場景是 null。 */
  readonly door: RouteLeg | null
}

/** 引路的唯一算法：世界地圖的預覽與提示、核心的實際移動都由它算，三者才一致。走不到是 null。 */
export function planGuide(world: World, { mapId, at, level, foundStairs }: Traveller, to: RouteQuery['to']): Guide | null {
  const query = { from: { mapId, at: toLocal(world, mapId, tileOf(at)) }, to, level }
  // 認得的路不夠時，只要這一站不必走沒找到的下樓口就照樣帶：更遠處的樓口當作之後會找到。
  const elsewhere = () => Object.keys(world.maps).filter(id => !sameSpace(world, mapId, id))
  const route = findRoute(world, { ...query, foundStairs }) ?? findRoute(world, { ...query, foundStairs: [...foundStairs, ...elsewhere()] })
  if (!route) return null
  const leave = route.tiles.findIndex(step => !sameSpace(world, mapId, step.mapId))
  const stage = leave < 0 ? route.tiles : route.tiles.slice(0, leave)
  return {
    tiles: stage.map(step => toWorld(world, step.mapId, step.at)),
    maps: [mapId, ...route.legs.map(leg => leg.to)],
    door: route.legs.find(leg => !sameSpace(world, leg.mapId, leg.to)) ?? null,
    crossed: route.crossed,
  }
}
