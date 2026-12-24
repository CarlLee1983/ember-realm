/** 岩壁的每個像素屬於哪裡、畫在誰前面。烘焙腳本與逐格測試算的是同一份。 */
import { isWalkable, type GameMap } from '../core/map'
import { caveField, noise, smooth } from './cave-shape'
import { caveZone } from './cave-zone'

/** 岩壁的最高點（像素）。 */
export const crest = 90

/** 角色圖的高、腳下圈伸出的深度與半寬（像素）：只有蓋得到這個範圍的岩石需要依深度排序。 */
const actorHeight = 130, actorFoot = 8, actorHalf = 48
const bin = 8

export interface RockPixel {
  /** 岩石上看得到的那一點：格座標與高度。 */
  readonly x: number
  readonly y: number
  readonly z: number
  readonly row: number
  /** 岩石本身的不透明度；往實心深處淡出。 */
  readonly solid: number
  /** 角色走得到它後面：另外依列切片。 */
  readonly standing: boolean
  /** 畫面上這一點的地面是洞窟的暗岩，淡出可以墊暗岩色；壓在石磚地面上的岩石不墊。 */
  readonly backed: boolean
}

/** 同一斜向列的角色畫在岩石之上：側邊鼓出來的岩石不切掉身體。 */
export const rockDepth = (row: number) => row - .02

/** 格線平面到世界座標的轉換：每格 32。 */
export const isoMatrix = [1, .5, -1, .5, 0, -16] as const
/** 暗岩底圖的鋪法：順著格線、縮到岩石顆粒和岩壁相近。 */
export const deepScale = .75

/** 世界座標這一點鋪到暗岩貼圖的哪個像素（`isoMatrix` 的反轉換）。墊實切片照它取色，和背景接得起來。 */
export const deepTexel = (sx: number, sy: number) => ({ u: (sx / 2 + sy + 16) / deepScale, v: (sy + 16 - sx / 2) / deepScale })

/**
 * 岩石上這一點屬於哪個斜向列（x+y）。鼓進可走格的岩石跟著它長出來的那個牆格，
 * 不然背後牆面鼓進角色腳下那一格，會和角色同列而畫到身前。
 */
export function rockRows(map: GameMap) {
  // 地圖外也算實心：北緣樓口背後的直牆在地圖外，要歸給它自己那一格。
  // 南緣例外、沿用邊界列：出口走道延伸出去的那幾格若算實心，拱腳的碎石會歸到拱門前面。
  const solid = (x: number, y: number) => !isWalkable(map, { x, y: Math.min(y, map.height - 1) })
  return (x: number, y: number) => {
    const cx = Math.round(x), cy = Math.round(y - 1e-6)
    if (solid(cx, cy)) return cx + cy
    let row = cx + cy, nearest = Infinity
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (!solid(i, j)) continue
      const d = Math.hypot(Math.max(0, Math.abs(x - i) - .5), Math.max(0, Math.abs(y - j) - .5))
      if (d < nearest) { nearest = d; row = i + j }
    }
    return row
  }
}

export function caveRock(map: GameMap, mapId: string) {
  const field = caveField(map, mapId)
  const { height: H, wide } = field

  /** 由上往下找射線第一個碰到的岩石。 */
  function cast(sx: number, sy: number) {
    const a = sx / 32
    for (let z = crest; z >= 0; z -= 2) {
      const s = (sy + z) / 16, x = (s + a) / 2, y = (s - a) / 2
      const h = H(x, y)
      if (z < h && h > 1.5) {
        let lo = z, hi = z + 2
        for (let n = 0; n < 4; n++) { const m = (lo + hi) / 2, t = (sy + m) / 16; if (m < H((t + a) / 2, (t - a) / 2)) lo = m; else hi = m }
        const t = (sy + lo) / 16
        return { x: (t + a) / 2, y: (t - a) / 2, z: lo }
      }
    }
  }

  /** 往實心深處岩頂逐漸淡出，露出地面上鋪的暗岩；邊界加雜訊才不是一刀切。 */
  const solidity = ({ x, y, z }: { x: number; y: number; z: number }) => {
    if (z <= 30) return 1
    const w = wide(x, y)
    // 雜訊在深處收掉，整片實心才不會留下看不見卻佔圖塊的淡影。
    return 1 - smooth(.86, .975, w + (noise(x * 2.3, y * 2.3) - .5) * .08 * (1 - smooth(.95, .99, w)))
  }

  // 每個 8px 小格後面最靠後的可走格列號。
  const left = -(map.height + 3) * 32, right = (map.width + 3) * 32
  const top = -crest - 64, bottom = (map.width + map.height + 4) * 16
  const binsX = Math.ceil((right - left) / bin), binsY = Math.ceil((bottom - top) / bin)
  const behind = new Int16Array(binsX * binsY).fill(32767)
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (!isWalkable(map, { x, y })) continue
    const fx = (x - y) * 32 - left, fy = (x + y) * 16 - top
    for (let j = Math.max(0, Math.floor((fy - actorHeight) / bin)); j < Math.min(binsY, Math.ceil((fy + actorFoot) / bin)); j++) {
      for (let i = Math.max(0, Math.floor((fx - actorHalf) / bin)); i < Math.min(binsX, Math.ceil((fx + actorHalf) / bin)); i++) {
        const k = j * binsX + i
        behind[k] = Math.min(behind[k]!, x + y)
      }
    }
  }
  const behindRow = (sx: number, sy: number) => {
    const i = Math.floor((sx - left) / bin), j = Math.floor((sy - top) / bin)
    return i < 0 || j < 0 || i >= binsX || j >= binsY ? 32767 : behind[j * binsX + i]!
  }

  const rowOf = rockRows(map)
  const inCave = caveZone(map, mapId)

  /** 世界座標這一點看到的岩石。 */
  function pixel(sx: number, sy: number): RockPixel | undefined {
    const hit = cast(sx, sy)
    if (!hit) return
    const row = rowOf(hit.x, hit.y)
    const backed = inCave(Math.round((sy / 16 + sx / 32) / 2), Math.round((sy / 16 - sx / 32) / 2))
    return { ...hit, row, solid: solidity(hit), standing: behindRow(sx, sy) < row, backed }
  }

  /** 世界座標這一點的地面要蓋多少暗岩。岩石底下整片暗岩，墊實的切片和背景才是同一個顏色。 */
  function shade(sx: number, sy: number) {
    const x = (sy / 16 + sx / 32) / 2, y = (sy / 16 - sx / 32) / 2
    if (cast(sx, sy)) return 1
    // 地圖外走不到：一格之內沒入黑暗。南緣出口在門前就開始暗，邊界才不是一刀切。
    const outside = Math.max(-.5 - x, x - map.width + .5, -.5 - y)
    const soft = field.soft(x, y)
    // 南緣收掉的牆底下是暗岩，不然露出一長條地面。
    return Math.max(.7 * smooth(.1, .55, soft), field.sunk(y) * smooth(.05, .55, soft), smooth(.86, .97, wide(x, y)), smooth(0, 1, outside), smooth(-.75, 1, y - map.height + .5))
  }

  return { ...field, bounds: { left, right, top, bottom }, pixel, shade }
}
