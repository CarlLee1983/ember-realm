import { outdoorRegions, physicalMap, sameSpace, toWorld } from './core/overland'
import { doorwaysOf, inRect, type Rect, type Terrain, type Tile } from './core/map'
import { revealedConnections } from './core/stairs'
import type { World } from './core/world'

export interface Levels {
  readonly from: number
  readonly to: number
}

export const levelText = ({ from, to }: Levels) => 'Lv.' + from + '–' + to

/** 大陸上的一塊：據點，或一個練功區在一張圖上佔的範圍（大陸座標）。 */
export interface ContinentPlace {
  readonly mapId: string
  readonly name: string
  readonly levels?: Levels
  readonly rect: Rect
}

/** 通往獨立場景的入口，一座場景可以有好幾個門口。 */
export interface ContinentEntrance {
  readonly mapId: string
  readonly name: string
  readonly levels?: Levels
  readonly doors: readonly Tile[]
}

export interface Continent {
  readonly width: number
  readonly height: number
  /** 不屬於任何一張圖的格子是 null：大陸輪廓外的留白。 */
  readonly terrain: readonly (readonly (Terrain | null)[])[]
  readonly regions: readonly (Rect & { readonly id: string })[]
  readonly settlements: readonly ContinentPlace[]
  readonly areas: readonly ContinentPlace[]
  readonly entrances: readonly ContinentEntrance[]
  /** 一條航線的往返只列一次。 */
  readonly routes: readonly { readonly from: Tile; readonly to: Tile }[]
}

const terrains = new WeakMap<World, Continent['terrain']>()

function terrainOf(world: World): Continent['terrain'] {
  const cached = terrains.get(world)
  if (cached) return cached
  const regions = outdoorRegions(world)
  const terrain = physicalMap(world, regions[0]!.id).terrain
    .map((row, y) => row.map((kind, x) => regions.some(region => inRect(region, { x, y })) ? kind : null))
  terrains.set(world, terrain)
  return terrain
}

export const placeName = (world: World, id: string) => world.maps[id]!.settlement?.name ?? world.maps[id]!.name

export const zonesOn = (world: World, id: string) => world.zones.filter(zone => zone.maps.some(entry => entry.mapId === id))

/** 一座場景佔好幾個區時取頭尾。 */
export function levelsOf(world: World, id: string): Levels | undefined {
  const zones = zonesOn(world, id)
  return zones.length ? { from: zones[0]!.levels.from, to: zones.at(-1)!.levels.to } : undefined
}

/** 整塊大陸的內容，全部由世界資料推導；遊戲的大陸頁與官網共用。沒有連續戶外的世界沒有大陸。 */
export function continentOf(world: World, foundStairs: readonly string[]): Continent | undefined {
  const regions = outdoorRegions(world)
  if (!regions.length) return undefined
  const { width, height } = physicalMap(world, regions[0]!.id)
  const settlements: ContinentPlace[] = []
  const areas: ContinentPlace[] = []
  const entrances = new Map<string, Tile[]>()
  const routes = new Map<string, { from: Tile; to: Tile }>()
  for (const [id, origin] of Object.entries(world.outdoors!)) {
    const map = world.maps[id]!
    const whole = { x: origin.x, y: origin.y, width: map.width, height: map.height }
    if (map.settlement) {
      settlements.push({ mapId: id, name: map.settlement.name, rect: whole })
    } else {
      const zones = zonesOn(world, id)
      for (const zone of zones) {
        const rect = zone.maps.find(entry => entry.mapId === id)!.rect
        areas.push({
          mapId: id,
          name: zones.length > 1 ? zone.name : map.name,
          levels: zone.levels,
          rect: rect ? { ...toWorld(world, id, rect), width: rect.width, height: rect.height } : whole,
        })
      }
    }
    const gates = revealedConnections(world, foundStairs, id).filter(portal => !sameSpace(world, id, portal.to))
    for (const [gate] of doorwaysOf(gates)) {
      entrances.set(gate!.to, [...entrances.get(gate!.to) ?? [], toWorld(world, id, gate!.at)])
    }
    for (const npc of map.npcs) {
      if (npc.role !== 'ferryman' || !sameSpace(world, id, npc.to)) continue
      const ends = [id, npc.to].sort().join()
      if (!routes.has(ends)) routes.set(ends, { from: toWorld(world, id, npc.at), to: toWorld(world, npc.to, npc.arrival) })
    }
  }
  return {
    width, height, terrain: terrainOf(world), regions, settlements, areas, routes: [...routes.values()],
    entrances: Array.from(entrances, ([mapId, doors]) => ({ mapId, name: placeName(world, mapId), levels: levelsOf(world, mapId), doors })),
  }
}

/** 某一格屬於哪張圖；留白不屬於任何圖。 */
export function continentMapAt(continent: Continent, at: Tile): string | undefined {
  return continent.regions.find(region => inRect(region, at))?.id
}
