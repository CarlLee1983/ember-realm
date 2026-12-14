import { tileOf, type Point, type Tile } from '../core/map'
import { artSizes } from '../data/art'

export const VIEW = { width: 960, height: 540 }
export const TILE = { width: 64, height: 32 }
export const PANEL_HEIGHT = 96
/** 建築方塊側面的高度（像素）：方塊圖高度扣掉頂面菱形。 */
export const BUILDING_HEIGHT = artSizes.block.height - artSizes.tile.height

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

/**
 * 點 world 是否落在格子 building 上建築方塊的輪廓內（地塊菱形往上拉高 BUILDING_HEIGHT 的外框）。
 * 輪廓左右對稱：在水平偏移 dx 處，上緣是屋頂菱形的上緣、下緣是地塊菱形的下緣。
 */
export function buildingCovers(building: Point, world: Point): boolean {
  const at = project(building)
  const dx = Math.abs(world.x - at.x)
  const dy = world.y - at.y
  if (dx > TILE.width / 2) return false
  const halfHeight = (TILE.height / 2) * (1 - dx / (TILE.width / 2))
  return dy >= -halfHeight - BUILDING_HEIGHT && dy <= halfHeight
}
