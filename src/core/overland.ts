import { inRect, type GameMap, type Point, type Portal, type Rect, type Terrain, type Tile } from './map'
import { mapOf, type World } from './world'

type Region = Rect & { readonly id: string }
type Connection = Portal & { readonly walk: boolean }

export interface Overland {
  readonly regions: readonly Region[]
  readonly maps: Readonly<Record<string, GameMap>>
}

const origins: Readonly<Record<string, Point>> = {
  town: { x: 2, y: 0 }, field: { x: 2, y: 20 }, highlands: { x: 38, y: 32 },
  ferry: { x: 2, y: 80 }, wastes: { x: 2, y: 104 }, keep: { x: 0, y: 160 },
  marsh: { x: 2, y: 186 }, canyon: { x: 2, y: 238 },
}

// 道路延續北側獵場，到據點第一格才進安全區。引路端點留在兩張原圖內。
const roads = [
  { id: 'field', to: 'ferry', x: 11, y: 76, width: 2, height: 4 },
  { id: 'wastes', to: 'keep', x: 16, y: 156, width: 2, height: 4 },
]

export function outdoorRegions(world: World): readonly Region[] {
  return world.overland?.regions ?? []
}

export function physicalMap(world: World, id: string): GameMap {
  return world.overland?.maps[id] ?? mapOf(world, id)
}

export function spaceOf(world: World, id: string): string {
  return world.overland && origins[id] ? 'overland' : id
}

export function sameSpace(world: World, a: string, b: string): boolean {
  return spaceOf(world, a) === spaceOf(world, b)
}

export function toWorld(world: World, id: string, local: Point): Point {
  const origin = world.overland && origins[id]
  return origin ? { x: local.x + origin.x, y: local.y + origin.y } : local
}

export function toLocal(world: World, id: string, point: Point): Point {
  const origin = world.overland && origins[id]
  return origin ? { x: point.x - origin.x, y: point.y - origin.y } : point
}

export function regionAt(world: World, id: string, point: Point): string {
  if (!world.overland || !origins[id]) return id
  return world.overland.regions.find(r => inRect(r, point))?.id ?? roads.find(r => inRect(r, point))?.id ?? id
}

export function connectionsFrom(world: World, id: string): readonly Connection[] {
  const links = mapOf(world, id).portals.map(p => ({ ...p, walk: !!world.overland && sameSpace(world, id, p.to) }))
  if (world.overland) for (const road of roads) {
    if (id !== road.id && id !== road.to) continue
    const north = toLocal(world, road.id, { x: road.x, y: road.y - 1 })
    const south = toLocal(world, road.to, { x: road.x, y: road.y + road.height })
    links.push(id === road.id
      ? { to: road.to, at: north, arrival: south, walk: true }
      : { to: road.id, at: south, arrival: north, walk: true })
  }
  return links
}

export function withOverland(source: World): World {
  if (source.overland) return source
  const regions = Object.entries(origins).map(([id, origin]) => {
    const { width, height } = mapOf(source, id)
    return { id, ...origin, width, height }
  })
  const maps: Record<string, GameMap> = {}
  const world = { ...source, overland: { regions, maps } }
  const width = Math.max(...regions.map(r => r.x + r.width))
  const height = Math.max(...regions.map(r => r.y + r.height))
  const terrain = Array.from({ length: height }, () => Array<Terrain>(width).fill('cliff'))
  for (const region of regions) {
    const map = mapOf(source, region.id)
    map.terrain.forEach((row, y) => terrain[y + region.y].splice(region.x, region.width, ...row))
  }
  for (const road of roads) {
    for (let y = road.y; y <= road.y + road.height; y++) terrain[y].fill('road', road.x, road.x + road.width)
  }
  terrain[41][38] = 'cliff' // 高地只連野外深處
  terrain[19].fill('water', 19, 28) // 延伸爐火鎮水岸，保留首領深度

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
    maps[id] = origins[id]
      ? { ...map, ...shared, spawn: toWorld(world, id, map.spawn), ...(map.entrance ? { entrance: toWorld(world, id, map.entrance) } : {}) }
      : { ...map, portals: gates(id) }
  }
  return world
}
