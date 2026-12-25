import { inRect, type GameMap, type Point, type Portal, type Rect, type Terrain, type Tile } from './map'
import { mapOf, type World } from './world'

type Region = Rect & { readonly id: string }
type Connection = Portal & { readonly walk: boolean }

export interface Overland {
  readonly regions: readonly Region[]
  readonly maps: Readonly<Record<string, GameMap>>
}

export function outdoorRegions(world: World): readonly Region[] {
  return world.overland?.regions ?? []
}

export function physicalMap(world: World, id: string): GameMap {
  return world.overland?.maps[id] ?? mapOf(world, id)
}

/** 這張圖在大陸上的左上角；不在連續戶外就沒有。 */
function originOf(world: World, id: string): Tile | undefined {
  return world.overland && world.outdoors?.[id]
}

export function spaceOf(world: World, id: string): string {
  return originOf(world, id) ? 'overland' : id
}

export function sameSpace(world: World, a: string, b: string): boolean {
  return spaceOf(world, a) === spaceOf(world, b)
}

export function toWorld(world: World, id: string, local: Point): Point {
  const origin = originOf(world, id)
  return origin ? { x: local.x + origin.x, y: local.y + origin.y } : local
}

export function toLocal(world: World, id: string, point: Point): Point {
  const origin = originOf(world, id)
  return origin ? { x: point.x - origin.x, y: point.y - origin.y } : point
}

export function regionAt(world: World, id: string, point: Point): string {
  if (!originOf(world, id)) return id
  return world.overland?.regions.find(r => inRect(r, point))?.id ?? id
}

export function connectionsFrom(world: World, id: string): readonly Connection[] {
  return mapOf(world, id).portals.map(p => ({ ...p, walk: !!world.overland && sameSpace(world, id, p.to) }))
}

export function withOverland(source: World): World {
  if (source.overland || !source.outdoors) return source
  // 據點排前面：矩形重疊的格子歸據點（checkWorld 要求被蓋住的野外格不可走、沒有生成點與切換點），所以查區取第一個命中、拼接時據點最後寫。
  const regions = Object.entries(source.outdoors).map(([id, origin]) => {
    const { width, height } = mapOf(source, id)
    return { id, ...origin, width, height }
  }).sort((a, b) => Number(!!mapOf(source, b.id).settlement) - Number(!!mapOf(source, a.id).settlement))
  const maps: Record<string, GameMap> = {}
  const world = { ...source, overland: { regions, maps } }
  const width = Math.max(...regions.map(r => r.x + r.width))
  const height = Math.max(...regions.map(r => r.y + r.height))
  const terrain = Array.from({ length: height }, () => Array<Terrain>(width).fill('cliff'))
  for (const region of [...regions].reverse()) {
    const map = mapOf(source, region.id)
    map.terrain.forEach((row, y) => terrain[y + region.y].splice(region.x, region.width, ...row))
  }
  const shift = (id: string) => <T extends { at: Tile }>(entry: T) => ({ ...entry, at: toWorld(world, id, entry.at) })
  const gates = (id: string) => mapOf(source, id).portals
    .filter(p => !sameSpace(world, id, p.to))
    .map(p => ({ ...p, at: toWorld(world, id, p.at), arrival: toWorld(world, p.to, p.arrival) }))
  const shared = {
    width, height, terrain,
    safeZone: regions.flatMap(({ id }) => mapOf(source, id).safeZone.map(r => ({ ...r, ...toWorld(world, id, r) }))),
    npcs: regions.flatMap(({ id }) => mapOf(source, id).npcs.map(shift(id))),
    monsterSpawns: regions.flatMap(({ id }) => mapOf(source, id).monsterSpawns.map(shift(id))),
    bossSpawns: regions.flatMap(({ id }) => mapOf(source, id).bossSpawns.map(shift(id))),
    portals: regions.flatMap(({ id }) => gates(id)),
  }
  for (const [id, map] of Object.entries(source.maps)) {
    // 入口和出生點一樣屬於各圖自己，不併進 shared；物理圖一律是大陸座標，world.maps 保持當地座標。
    maps[id] = originOf(world, id)
      ? { ...map, ...shared, spawn: toWorld(world, id, map.spawn), ...(map.entrance ? { entrance: toWorld(world, id, map.entrance) } : {}) }
      : { ...map, portals: gates(id) }
  }
  return world
}
