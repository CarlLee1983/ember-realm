import { blocksSightAt, tileOf, type GameMap, type Point, type Tile } from './map'

/** 切比雪夫距離：斜向也算一格，與八方向移動一致。 */
export function chebyshev(a: Point, b: Point): number {
  const from = tileOf(a)
  const to = tileOf(b)
  return Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))
}

/** 從 a 所在格到 b 所在格的格線（Bresenham）：依序列出每一格，不含起點、含終點；同格為空。視線與位移共用。 */
export function lineTiles(a: Point, b: Point): readonly Tile[] {
  const from = tileOf(a)
  const to = tileOf(b)
  const dx = Math.abs(to.x - from.x)
  const dy = Math.abs(to.y - from.y)
  const stepX = from.x < to.x ? 1 : -1
  const stepY = from.y < to.y ? 1 : -1
  const tiles: Tile[] = []
  let tile: Tile = from
  let error = dx - dy
  while (tile.x !== to.x || tile.y !== to.y) {
    const doubled = 2 * error
    tile = { x: doubled > -dy ? tile.x + stepX : tile.x, y: doubled < dx ? tile.y + stepY : tile.y }
    if (doubled > -dy) error -= dy
    if (doubled < dx) error += dx
    tiles.push(tile)
  }
  return tiles
}

/** 兩格之間的格線（不含起訖兩格）有沒有擋視線的格子；相鄰或同格一定看得到。 */
export function lineOfSight(map: GameMap, a: Point, b: Point): boolean {
  return lineTiles(a, b).slice(0, -1).every(tile => !blocksSightAt(map, tile))
}

/** 從 from 出手，to 這格在射程內且看得到。 */
export function canSee(map: GameMap, from: Point, to: Point, range: number): boolean {
  return chebyshev(from, to) <= range && lineOfSight(map, from, to)
}
