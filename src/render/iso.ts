import { tileOf, type Point, type Tile } from '../core/map'

export const VIEW = { width: 960, height: 540 }
export const TILE = { width: 64, height: 32 }
export const PANEL_HEIGHT = 96
/** 建築佔位方塊的高度（像素）。 */
export const BUILDING_HEIGHT = 40

/** 格子（格心在整數座標）轉成世界像素座標。 */
export function project(tile: Point): Point {
  return {
    x: ((tile.x - tile.y) * TILE.width) / 2,
    y: ((tile.x + tile.y) * TILE.height) / 2,
  }
}

export function unproject(point: Point): Tile {
  const across = point.x / (TILE.width / 2)
  const down = point.y / (TILE.height / 2)
  return tileOf({ x: (across + down) / 2, y: (down - across) / 2 })
}

/** 物件深度：越靠近畫面下方（x + y 越大）越晚繪製，所以會遮住後面的物件。 */
export function depthOf(tile: Point): number {
  return tile.x + tile.y
}
