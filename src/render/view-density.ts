import { VIEW } from './iso'
import type { Point } from '../core/map'
import { panelLayout } from './theme'

/** CSS 延用介面的縮放規則，畫布才配合螢幕的像素密度。 */
export function viewSize(width: number, height: number, dpr: number, classic: boolean) {
  const fit = Math.min(width / VIEW.width, height / VIEW.height)
  const scale = !classic && fit >= 1 ? Math.floor(fit) : fit
  const density = Math.min(4, Math.max(2, scale * dpr))
  return {
    cssWidth: VIEW.width * scale,
    cssHeight: VIEW.height * scale,
    width: Math.round(VIEW.width * density),
    height: Math.round(VIEW.height * density),
  }
}

type Bounds = { left: number; top: number; width: number; height: number }

function align(value: number, zoom: number) {
  return Math.round(value * zoom) / zoom
}

/** Phaser 的內建限界假設縮放原點在中心。左上角縮放時，限界使用世界座標。 */
export function cameraScroll(at: Point, bounds: Bounds, zoomX: number, zoomY: number) {
  const { left, top, width, height } = bounds
  return {
    x: Math.max(left, Math.min(left + width - VIEW.width, align(at.x - VIEW.width / 2, zoomX))),
    y: Math.max(top, Math.min(top + height - VIEW.height, align(at.y - panelLayout.top / 2, zoomY))),
  }
}
