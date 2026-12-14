import EasyStar from 'easystarjs'
import { terrainAt, walkable, type GameMap, type Tile } from './map'

const open = 0
const blocked = 1

export class Pathfinder {
  private readonly finder = new EasyStar.js()
  private readonly walkableTiles: Tile[] = []

  constructor(private readonly map: GameMap) {
    this.finder.setGrid(
      map.terrain.map(row => row.map(kind => (walkable[kind] ? open : blocked))),
    )
    this.finder.setAcceptableTiles([open])
    this.finder.enableDiagonals()
    this.finder.disableCornerCutting()
    this.finder.enableSync()
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (walkable[map.terrain[y]![x]!]) this.walkableTiles.push({ x, y })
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

  /** 目的地不可達時，改走到離它最近、且走得到的格子。 */
  findNearest(from: Tile, target: Tile): Tile[] {
    const direct = this.find(from, target)
    if (direct) return direct
    const byDistance = this.walkableTiles
      .map(tile => ({ tile, distance: (tile.x - target.x) ** 2 + (tile.y - target.y) ** 2 }))
      .sort((a, b) => a.distance - b.distance || a.tile.y - b.tile.y || a.tile.x - b.tile.x)
    for (const { tile } of byDistance) {
      const route = this.find(from, tile)
      if (route) return route
    }
    return []
  }
}
