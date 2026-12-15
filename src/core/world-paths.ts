import { isWalkable, type GameMap, type Tile } from './map'
import type { MapId, World } from './world'

/** 從起點出發經場景切換點（兩個方向都算連通）到每張地圖要走過幾張地圖；到不了的地圖不在表裡。 */
export function hopsFrom(world: World, start: MapId): ReadonlyMap<MapId, number> {
  const links = new Map<MapId, MapId[]>()
  const link = (from: MapId, to: MapId) => links.set(from, [...(links.get(from) ?? []), to])
  for (const [id, map] of Object.entries(world.maps)) {
    for (const portal of map.portals) {
      link(id, portal.to)
      link(portal.to, id)
    }
  }
  const hops = new Map<MapId, number>([[start, 0]])
  for (const [id, count] of hops) for (const next of links.get(id) ?? []) if (!hops.has(next)) hops.set(next, count + 1)
  return hops
}

export const key = (tile: Tile) => tile.x + ',' + tile.y

/** 從出生點沿可通行的格子（上下左右）走得到的所有格子（鍵見 key）。 */
export function reachableTiles(map: GameMap): ReadonlySet<string> {
  return new Set(distancesFrom(map, [map.spawn]).keys())
}

/** 從 starts 出發沿可通行的格子（上下左右）走到每一格的步數；走不到的格子不在表裡（鍵見 key）。 */
export function distancesFrom(map: GameMap, starts: readonly Tile[]): ReadonlyMap<string, number> {
  const distances = new Map<string, number>(starts.filter(tile => isWalkable(map, tile)).map(tile => [key(tile), 0]))
  const queue = starts.filter(tile => isWalkable(map, tile))
  for (const tile of queue) {
    const here = distances.get(key(tile)) ?? 0
    for (const next of [{ x: tile.x + 1, y: tile.y }, { x: tile.x - 1, y: tile.y }, { x: tile.x, y: tile.y + 1 }, { x: tile.x, y: tile.y - 1 }]) {
      if (distances.has(key(next)) || !isWalkable(map, next)) continue
      distances.set(key(next), here + 1)
      queue.push(next)
    }
  }
  return distances
}

/** 地圖的入口：走進這張地圖的場景切換點的落腳格，只算來自離起點較近的地圖（鏈上前一個）的那些；找不到就是出生點。 */
export function entranceTiles(world: World, mapId: MapId): readonly Tile[] {
  const hops = hopsFrom(world, world.start)
  const mine = hops.get(mapId) ?? 0
  const arrivals = Object.entries(world.maps).flatMap(([otherId, other]) => ((hops.get(otherId) ?? Number.POSITIVE_INFINITY) < mine ? other.portals.filter(portal => portal.to === mapId).map(portal => portal.arrival) : []))
  const map = world.maps[mapId]
  return arrivals.length > 0 ? arrivals : map ? [map.spawn] : []
}
