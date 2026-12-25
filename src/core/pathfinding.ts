import EasyStar from 'easystarjs'
import { inSafeZone, portalAt, terrainAt, walkable, type GameMap, type Tile } from './map'

const open = 0
const blocked = 1

export interface PathfinderOptions {
  /** 安全區的格子當作不能走（怪物用）。 */
  readonly avoidSafeZone?: boolean
  /** 戶外玩家只有明確指定入口時才踏上切換點。 */
  readonly avoidPortals?: boolean
}

// 禁止切角時，每個斜步都可拆成兩個直步，四向連通即可判斷可達性。
function components(grid: number[][], tiles: Tile[]): number[][] {
  const labels = grid.map(row => row.map<number>(cell => cell === open ? 0 : -1))
  let id = 0
  const queue: Tile[] = []
  const visit = (x: number, y: number) => {
    if (labels[y]?.[x] !== 0) return
    labels[y][x] = id
    queue.push({ x, y })
  }
  for (const start of tiles) {
    if (labels[start.y][start.x]) continue
    id++
    visit(start.x, start.y)
    for (const { x, y } of queue) {
      visit(x - 1, y)
      visit(x + 1, y)
      visit(x, y - 1)
      visit(x, y + 1)
    }
    queue.length = 0
  }
  return labels
}

function createFinder(grid: number[][]) {
  const finder = new EasyStar.js()
  finder.setGrid(grid)
  finder.setAcceptableTiles([open])
  finder.enableDiagonals()
  finder.disableCornerCutting()
  finder.enableSync()
  return finder
}

function findRoute(finder: EasyStar.js, from: Tile, to: Tile): Tile[] | null {
  let route: Tile[] | null = null
  finder.findPath(from.x, from.y, to.x, to.y, path => { route = path?.slice(1) ?? null })
  finder.calculate()
  return route
}

export class Pathfinder {
  private readonly finder: EasyStar.js
  private readonly labels: number[][]
  private readonly grid: number[][]
  private readonly entrances: Tile[] = []
  private readonly walkableTiles: Tile[] = []

  constructor(private readonly map: GameMap, { avoidSafeZone = false, avoidPortals = false }: PathfinderOptions = {}) {
    this.grid = map.terrain.map((row, y) => row.map((terrain, x) => {
      if (!walkable[terrain] || map.npcs.some(npc => npc.at.x === x && npc.at.y === y) ||
        (avoidSafeZone && inSafeZone(map, { x, y }))) return blocked
      const tile = { x, y }
      if (avoidPortals && portalAt(map, tile)) {
        this.entrances.push(tile)
        return blocked
      }
      this.walkableTiles.push(tile)
      return open
    }))
    this.labels = components(this.grid, this.walkableTiles)
    this.finder = createFinder(this.grid)
  }

  // EasyStar 允許自阻擋格出發，第一步可以進入任一相鄰的連通區。
  private accessible({ x, y }: Tile): (tile: Tile) => boolean {
    const id = this.labels[y][x]
    if (id > 0) return tile => this.labels[tile.y][tile.x] === id
    const adjacent = [this.labels[y][x - 1], this.labels[y][x + 1], this.labels[y - 1]?.[x], this.labels[y + 1]?.[x]]
    return tile => adjacent.includes(this.labels[tile.y][tile.x])
  }

  /** 回傳不含起點的格子序列；起點等於終點時為空陣列，不可達時為 null。 */
  private find(from: Tile, to: Tile): Tile[] | null {
    if (!terrainAt(this.map, from) || !terrainAt(this.map, to)) return null
    if (from.x === to.x && from.y === to.y) return []
    if (this.labels[to.y][to.x] > 0 && !this.accessible(from)(to)) return null
    // EasyStar 同步使用同一份 grid，僅在本次搜尋開啟指定入口。
    const opened = this.entrancesWith(to)
    for (const { x, y } of opened) this.grid[y][x] = open
    try {
      return findRoute(this.finder, from, to)
    } finally {
      for (const { x, y } of opened) this.grid[y][x] = blocked
    }
  }

  /** 指定入口，連同去處與落腳點都相同的其他格：2×3 下樓口靠牆那幾格要穿過旁邊的格子才到得了。 */
  private entrancesWith(to: Tile): readonly Tile[] {
    if (!this.entrances.some(p => p.x === to.x && p.y === to.y)) return []
    const chosen = portalAt(this.map, to)!
    return this.entrances.filter(p => {
      const portal = portalAt(this.map, p)!
      return portal.to === chosen.to && portal.arrival.x === chosen.arrival.x && portal.arrival.y === chosen.arrival.y
    })
  }

  /** 臨時遇阻只在附近繞行，取路程最短的空位；不改動共用地圖或搜尋全圖後備格。 */
  detour(from: Tile, goals: readonly Tile[], occupied: readonly Tile[]): Tile[] | null {
    if (!goals.length) return null
    const xs = goals.map(tile => tile.x), ys = goals.map(tile => tile.y)
    const margin = 4
    const left = Math.max(0, Math.min(from.x, ...xs) - margin), right = Math.max(from.x, ...xs) + margin + 1
    const top = Math.max(0, Math.min(from.y, ...ys) - margin), bottom = Math.max(from.y, ...ys) + margin + 1
    const grid = this.grid.slice(top, bottom).map(row => row.slice(left, right))
    const finder = createFinder(grid)
    // 角色只阻擋落腳，不算牆角；暫時占位不留在共用的 finder。
    for (const { x, y } of occupied) {
      if (x >= left && x < right && y >= top && y < bottom) finder.avoidAdditionalPoint(x - left, y - top)
    }
    const local = ({ x, y }: Tile) => ({ x: x - left, y: y - top })
    const start = local(from)
    let best: Tile[] | null = null
    let shortest = Infinity
    for (const goal of goals) {
      if (Math.hypot(goal.x - from.x, goal.y - from.y) >= shortest) continue
      const route = findRoute(finder, start, local(goal))
      if (!route?.length) continue
      let length = 0, previous = start
      for (const next of route) {
        length += Math.hypot(next.x - previous.x, next.y - previous.y)
        previous = next
      }
      if (length >= shortest) continue
      shortest = length
      best = route
    }
    return best?.map(({ x, y }) => ({ x: x + left, y: y + top })) ?? null
  }

  /** from 走得到 to（同一格也算）。 */
  reaches(from: Tile, to: Tile): boolean {
    if (!terrainAt(this.map, from) || !terrainAt(this.map, to)) return false
    if (this.labels[to.y][to.x] > 0) return this.accessible(from)(to)
    return this.find(from, to) !== null
  }

  /** 目的地不可達時，改走到離它最近、且走得到的格子；一樣近的格子取路程最短的。 */
  findNearest(from: Tile, target: Tile): Tile[] {
    const direct = this.find(from, target)
    if (direct) return direct
    if (!terrainAt(this.map, from)) return []
    const accessible = this.accessible(from)
    let nearest = Infinity
    const candidates: Tile[] = []
    // walkableTiles 已按列、欄排列。只為等距最近的可達格求實際路程。
    for (const tile of this.walkableTiles) {
      const distance = (tile.x - target.x) ** 2 + (tile.y - target.y) ** 2
      if (distance > nearest || !accessible(tile)) continue
      if (distance < nearest) {
        nearest = distance
        candidates.length = 0
      }
      candidates.push(tile)
    }
    let best: Tile[] | null = null
    for (const tile of candidates) {
      const route = this.find(from, tile)
      if (route && (!best || route.length < best.length)) best = route
    }
    return best ?? []
  }
}
