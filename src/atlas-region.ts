import { outdoorRegions, physicalMap, regionAt, sameSpace, toWorld } from './core/overland'
import { isWalkable, type GameMap, type Tile } from './core/map'
import type { Landmark } from './atlas-chart'
import { towerLookout } from './data/tower-map'
import type { World } from './core/world'

/** 保留地標的當地座標，地形則從實際可行走的世界裁出。 */
export function atlasRegion(world: World, id: string): GameMap & { landmarks?: Landmark[] } {
  const area = world.maps[id]
  if (id === 'tower') return { ...area, landmarks: [{ at: towerLookout, label: '船形刻痕 · 望海臺' }] }
  const region = outdoorRegions(world).find(r => r.id === id)
  if (!region) return area
  const map = physicalMap(world,id)
  // 被據點蓋住的那一塊不屬於這張圖，畫成斷崖。
  const terrain = map.terrain.slice(region.y,region.y + region.height).map((row,y) => row.slice(region.x,region.x + region.width)
    .map((kind,x) => regionAt(world,id,{x:region.x + x,y:region.y + y}) === id ? kind : 'cliff'))
  const landmarks: Landmark[] | undefined = id === 'field' ? [
    { at: { x: 8, y: 19 }, label: '林間獵營' },
    { at: { x: 17, y: 28 }, label: '深野舊哨塔' },
    { at: { x: 25, y: 15 }, label: '東岸映月池' },
  ] : undefined
  return { ...area, terrain, ...(landmarks ? { landmarks } : {}) }
}

/** 先檢查圖幅，避免點擊留白時誤選到相鄰地區的可走格。 */
export function atlasTarget(world: World, from: string, id: string, area: GameMap, at: Tile): Tile | null {
  return sameSpace(world,from,id) && isWalkable(area,at) ? toWorld(world,id,at) : null
}
