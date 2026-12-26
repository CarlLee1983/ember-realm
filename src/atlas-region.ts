import { connectionsFrom, outdoorRegions, physicalMap, regionAt, sameSpace, toWorld } from './core/overland'
import { isWalkable, type GameMap, type Tile } from './core/map'
import type { Landmark } from './atlas-chart'
import { towerLookout } from './data/tower-top-map'
import type { World } from './core/world'

/** 保留地標的當地座標，地形則從實際可行走的世界裁出，含歸北方獵場的接道路段。 */
export function atlasRegion(world: World, id: string): GameMap & { landmarks?: Landmark[] } {
  const area = world.maps[id]
  if (id === 'tower-top') return { ...area, landmarks: [{ at: towerLookout, label: '船形刻痕 · 望海臺' }] }
  const region = outdoorRegions(world).find(r => r.id === id)
  if (!region) return area
  const map = physicalMap(world,id)
  let { height } = region
  for (const link of connectionsFrom(world,id)) {
    if (!link.walk || link.at.y !== region.height - 1) continue
    const x = region.x + link.at.x
    while (regionAt(world,link.to,{ x, y:region.y + height }) === id) height++
  }
  const terrain = map.terrain.slice(region.y,region.y + height).map(row => row.slice(region.x,region.x + region.width))
  const landmarks: Landmark[] | undefined = id === 'field' ? [
    { at: { x: 8, y: 19 }, label: '林間獵營' },
    { at: { x: 17, y: 28 }, label: '深野舊哨塔' },
    { at: { x: 25, y: 15 }, label: '東岸映月池' },
  ] : undefined
  return { ...area, height, terrain, ...(landmarks ? { landmarks } : {}) }
}

/** 先檢查圖幅，避免點擊留白時誤選到相鄰地區的可走格。 */
export function atlasTarget(world: World, from: string, id: string, area: GameMap, at: Tile): Tile | null {
  return sameSpace(world,from,id) && isWalkable(area,at) ? toWorld(world,id,at) : null
}
