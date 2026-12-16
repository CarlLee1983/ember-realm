import EasyStar from 'easystarjs'
import { inSafeZone, terrainAt, walkable, type GameMap, type Tile } from './map'

const open = 0
const blocked = 1

export interface PathfinderOptions {
  /** 安全區的格子當作不能走（怪物用）。 */
  readonly avoidSafeZone?: boolean
}

export class Pathfinder {
  private readonly finder = new EasyStar.js()
  private readonly walkableTiles: Tile[] = []

  /** 不可通行的地形與 NPC 站的格子擋路；avoidSafeZone 時安全區也擋路。 */
  constructor(private readonly map: GameMap, { avoidSafeZone = false }: PathfinderOptions = {}) {
    const passable = ({ x, y }: Tile) => {
      const terrain = terrainAt(map, { x, y })
      return terrain !== undefined && walkable[terrain] && !map.npcs.some(npc => npc.at.x === x && npc.at.y === y) && !(avoidSafeZone && inSafeZone(map, { x, y }))
    }
    this.finder.setGrid(map.terrain.map((row, y) => row.map((_, x) => (passable({ x, y }) ? open : blocked))))
    this.finder.setAcceptableTiles([open])
    this.finder.enableDiagonals()
    this.finder.disableCornerCutting()
    this.finder.enableSync()
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (passable({ x, y })) this.walkableTiles.push({ x, y })
      }
    }
  }

  /** 回傳不含起點的格子序列；起點等於終點時為空陣列，不可達時為 null。 */
  private find(from: Tile, to: Tile): Tile[] | null {
    if (!terrainAt(this.map, from) || !terrainAt(this.map, to)) return null
    let route: Tile[] | null = null
    this.finder.findPath(from.x, from.y, to.x, to.y, path => {
      route = path && path.filter(step => step.x !== from.x || step.y !== from.y)
    })
    this.finder.calculate()
    return route
  }

  /** from 走得到 to（同一格也算）。 */
  reaches(from: Tile, to: Tile): boolean {
    return this.find(from, to) !== null
  }

  /** 目的地不可達時，改走到離它最近、且走得到的格子；一樣近的格子取路程最短的。 */
  findNearest(from: Tile, target: Tile): Tile[] {
    const direct = this.find(from, target)
    if (direct) return direct
    const byDistance = this.walkableTiles
      .map(tile => ({ tile, distance: (tile.x - target.x) ** 2 + (tile.y - target.y) ** 2 }))
      .sort((a, b) => a.distance - b.distance || a.tile.y - b.tile.y || a.tile.x - b.tile.x)
    let best: { route: Tile[]; distance: number } | null = null
    for (const { tile, distance } of byDistance) {
      if (best && distance > best.distance) break
      const route = this.find(from, tile)
      if (route && (!best || route.length < best.route.length)) best = { route, distance }
    }
    return best?.route ?? []
  }
}
