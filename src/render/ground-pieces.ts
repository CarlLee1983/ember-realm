import type { GameMap, Point } from '../core/map'
import { TILE } from './iso'
import { groundBounds, overlapping } from './map-decor'

/** 世界座標上的一塊繪製範圍。 */
export type View = Readonly<{ left: number; top: number; right: number; bottom: number }>

/** 以 at 為中心、半徑 reach 的東西碰不碰得到這塊；沒有給範圍就是整張都畫。 */
export const shows = (view: View | undefined, at: Point, reach: number) => !view ||
  at.x + reach >= view.left && at.x - reach <= view.right && at.y + reach >= view.top && at.y - reach <= view.bottom

/** 壁燈光暈照到菱形地面外不到四格，再外面是一片漆黑。 */
const margin = 4

type Piece = Readonly<{
  offset: number; offsetY: number; width: number; height: number; pixelWidth: number; pixelHeight: number
  /** 虛空的取樣塊：畫出來後拉滿這個範圍，墊在切塊下面。 */
  backdrop?: Readonly<{ offset: number; offsetY: number; width: number; height: number }>
}>

const piece = (offset: number, offsetY: number, width: number, height: number): Piece =>
  ({ offset, offsetY, width, height, pixelWidth: width * 1.5, pixelHeight: height * 1.5 })

/**
 * 邊長 72 格起、或整片畫布超過 1600 萬像素（瘦長或 52×52 以上）的地圖整片外接矩形太耗記憶體：只建立蓋得到菱形地面的小塊，各自繪製。
 * 回傳空陣列表示這張圖照 `groundBounds` 的整條畫布繪製。
 */
export function groundPieces(map: GameMap): Piece[] {
  const { left, top, width, height, strips } = groundBounds(map)
  const whole = strips.reduce((sum, strip) => sum + strip.pixelWidth * strip.pixelHeight, 0)
  if (map.width < 72 && map.height < 72 && whole <= 16_000_000) return []
  const west = -(map.height + margin) * 32, east = (map.width + margin) * 32
  // 菱形的上緣是 V 字、下緣是倒 V 字，取每一欄裡最高與最低的那一點。
  const upper = (x: number) => Math.abs(x) / 2 - margin * 32
  const lower = (x: number) => 16 * (2 * Math.min(map.width + margin, map.height + margin + x / 32) - x / 32)
  // 沒有切塊的角落是虛空：左上與左下各取一點當底色，室內色調從 y = -3 格起才鋪。
  const tintTop = -TILE.height * 3 - top
  const backdrops = [
    { ...piece(0, 0, 2, 2), backdrop: { offset: 0, offsetY: 0, width, height: tintTop } },
    { ...piece(0, height - 2, 2, 2), backdrop: { offset: 0, offsetY: tintTop, width, height: height - tintTop } },
  ]
  return [...backdrops, ...overlapping(0, width, 514).flatMap(column => {
    const from = Math.max(west, left + column.offset), to = Math.min(east, left + column.offset + column.span)
    const within = (x: number) => Math.min(to, Math.max(from, x))
    // 起點取偶數，放大 1.5 倍後仍是整數像素。
    const first = Math.max(0, 2 * Math.floor((upper(within(0)) - top) / 2))
    const last = Math.min(height, 2 * Math.ceil((lower(within((map.width - map.height) * 32)) - top) / 2))
    return overlapping(first, last, 682).map(row => piece(column.offset, row.offset, column.span, row.span))
  })]
}
