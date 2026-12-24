import type { Point, Portal } from '../core/map'
import { depthOf } from './iso'

/** 畫下樓梯的切換點。礦坑支線的下行路口不用走近才看得到，資料上不是下樓口。 */
export const leadsDown = (mapId: string, portal: Portal) =>
  !!portal.stairsDown || (mapId === 'mine' && portal.to === 'shaft') || (mapId === 'shaft' && portal.to === 'core')

/** 並排的切換點共用一座門與一份地名：回傳門畫在哪一格，這一格不畫就回傳 null。下樓口有好幾列，門畫在靠牆的那一列。 */
export function doorAt(portals: readonly Portal[], portal: Portal): Point | null {
  const adjacent = (dx: number, dy = 0) => portals.some(other =>
    other.to === portal.to && other.at.y === portal.at.y + dy && other.at.x === portal.at.x + dx)
  if (adjacent(-1) || (portal.stairsDown && adjacent(0, -1))) return null
  return { x: portal.at.x + (adjacent(1) ? .5 : 0), y: portal.at.y }
}

/** 樓梯圖的深度跟著門走：並排兩格時只照左格算，右格北側的牆會蓋住石階。地表的城門與入口仍照切換點那一格。 */
export const doorDepth = (portal: Portal, door: Point, stairs: boolean) => depthOf(stairs ? door : portal.at) - .25
