/** 岩壁的形狀，只由地形、樓口與配置決定。烘焙腳本與測試算的是同一份，看得到的牆與能不能走才會一致。 */
import { terrainAt, type GameMap } from '../core/map'
import { caveFloor, isCave } from '../data/caves'
import { caveZone, gatePosts } from './cave-zone'
import { doorAt } from './portal-door'
import { stairwells } from './stairwell'

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const hash = (x: number, y: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy)
  return (hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx) * (1 - fy) + (hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx) * fy
}

/** 每格取樣數與地圖外延伸的格數。 */
const res = 8, pad = 8

/** 岩壁高度（螢幕像素）與兩種模糊遮罩：soft 貼著格子邊緣，wide 越往實心深處越接近 1。座標是格座標，格心在整數。 */
export function caveField(map: GameMap, mapId: string) {
  const spanX = (map.width + pad * 2) * res, spanY = (map.height + pad * 2) * res
  // 地圖外沿用最近的邊界格：貼邊的出口外面才不會被岩石封住。
  const solid = (x: number, y: number) =>
    terrainAt(map, { x: clamp(x, 0, map.width - 1), y: clamp(y, 0, map.height - 1) }) === 'building'
  const grid = (fill: (x: number, y: number) => number) => {
    const g = new Float32Array(spanX * spanY)
    for (let j = 0; j < spanY; j++) for (let i = 0; i < spanX; i++) g[j * spanX + i] = fill((i + .5) / res - pad - .5, (j + .5) / res - pad - .5)
    return g
  }
  const blur = (from: Float32Array, sigma: number) => {
    const r = Math.ceil(sigma * res * 2.4), k = Array.from({ length: r * 2 + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * (sigma * res) ** 2)))
    const sum = k.reduce((a, b) => a + b)
    for (const [step, length, lines, stride] of [[1, spanX, spanY, spanX], [spanX, spanY, spanX, 1]] as const) {
      const to = new Float32Array(from.length)
      for (let line = 0; line < lines; line++) {
        const start = line * stride
        for (let i = 0; i < length; i++) {
          let v = 0
          for (let n = -r; n <= r; n++) v += k[n + r]! * from[start + clamp(i + n, 0, length - 1) * step]!
          to[start + i * step] = v / sum
        }
      }
      from = to
    }
    return from
  }
  const sampler = (g: Float32Array) => (x: number, y: number) => {
    const u = clamp((x + pad + .5) * res - .5, 0, spanX - 1.001), v = clamp((y + pad + .5) * res - .5, 0, spanY - 1.001)
    const i = u | 0, j = v | 0, fx = u - i, fy = v - j, n = j * spanX + i
    return (g[n]! * (1 - fx) + g[n + 1]! * fx) * (1 - fy) + (g[n + spanX]! * (1 - fx) + g[n + spanX + 1]! * fx) * fy
  }
  const mask = grid((x, y) => solid(Math.round(x), Math.round(y)) ? 1 : 0)
  const softGrid = blur(mask, .42)
  const soft = sampler(softGrid), wide = sampler(blur(mask, 1.15))
  const inCave = caveZone(map, mapId)
  const raised = sampler(grid((x, y) => {
    // 混用樓層的石磚區不長岩石，在門框線上齊齊收掉。
    if (!inCave(Math.round(x), Math.round(y))) return 0
    const f = soft(x, y) + (noise(x * 1.1, y * 1.1) - .5) * .16 + (noise(x * 3.1 + 40, y * 3.1) - .5) * .13 + (noise(x * 8 + 9, y * 8) - .5) * .05
    if (f <= .3) return 0
    const top = 50 + 20 * smooth(.55, .95, wide(x, y)) + (noise(x * .7 + 7, y * .7) - .5) * 18 + (noise(x * 2.7, y * 2.7 + 5) - .5) * 9
    return top * (.66 * smooth(.47, .56, f) + .34 * smooth(.57, .72, f)) + smooth(.3, .5, f) * 5 * noise(x * 6, y * 6)
  }))
  // 嵌牆樓口只畫拱圈與門柱，背後要有一道直牆。
  const sites = stairwells(map, mapId).filter(({ at }) => inCave(at.x, at.y))
  // 貼著南緣的出口只有一座拱門、沒有嵌牆樓口：門前的岩石要壓到拱腳以下，拱門與門柱才完整。
  const arches = map.portals.filter(({ at }) => at.y === map.height - 1).flatMap(portal => doorAt(map.portals, portal) ?? [])
  // 走到南緣出口之外就沒有地方了：兩側的牆在邊界收掉，不然像另一條走道一直伸出去。
  const sunk = (y: number) => arches.length ? smooth(map.height - 1.4, map.height - .4, y) : 0
  const pairs = isCave(mapId) ? (caveFloor(mapId).gates ?? []).map(gate => gatePosts(map, gate)) : []
  // 靠鏡頭那根柱腳本來就埋在磚台裡（見 `bake-gate-frame.mjs`），只有遠的那根要露出柱腳。
  const posts = pairs.map(pair => pair.reduce((a, b) => b.x + b.y < a.x + a.y ? b : a))
  // 靠鏡頭那側緊貼實牆的下樓口（3F）。
  const walled = sites.filter(({ at, kind }) => kind === 'down' && [0, 1, 2].some(dy => solid(at.x + 2, at.y + dy)))
  const height = (x: number, y: number) => {
    let h = raised(x, y) * (1 - sunk(y))
    // 石門框前面的岩石壓低，柱腳才不會埋在石頭裡。
    for (const post of posts) {
      const front = x + y - post.x - post.y
      const side = Math.abs(x - y - post.x + post.y) * 32
      const open = front > -.25 ? 1 - smooth(36, 80, side) : 0
      // 坡度要比視線（每格 16px）緩：平行的話整片坡面只有全中或全不中，切出一道直邊。
      if (open > 0) h -= open * Math.max(0, h - 24 - Math.max(0, front - 1) * 13)
    }
    for (const door of arches) {
      const front = x + y - door.x - door.y
      // 兩側緩緩長回原高，切口才不是一道直邊。
      const open = front > -.25 ? 1 - smooth(52, 100, Math.abs(x - y - door.x + door.y) * 32) : 0
      if (open > 0) h -= open * Math.max(0, h - Math.max(0, front * 16 - 18))
    }
    for (const site of sites) {
      const { at, kind } = site
      // 上樓的石階往上蓋在牆面上，右前方的岩石太高會把石階切掉一截。
      if (kind === 'up' && x > at.x + 1.5 && x < at.x + 4 && y > at.y - .5 && y < at.y + 2) return Math.min(h, 28)
      // 靠鏡頭的岩石壓成比視線（每格 32px）緩的斜坡，石階、護欄與拱腳才看得到；平行會切出一道直邊。
      if (walled.includes(site)) {
        const front = Math.max(x - at.x - 1.5, y - at.y - 2.5), u = x - y - at.x + at.y
        const open = y > at.y - .5 && front > -.25 ? 1 - smooth(0, 1.5, Math.max(0, -3 - u, u - 2)) : 0
        if (open > 0) h -= open * Math.max(0, h - Math.max(0, front) * 26)
      }
      if (x < at.x - .6 || x > at.x + 1.6 || y > at.y + .5 || y < at.y - 2.5) continue
      return y > at.y - .5 ? 0 : Math.max(h, 72)
    }
    return h
  }
  /** 岩石被硬壓低的地方（下樓口前緣）。 */
  const lowered = (x: number, y: number) =>
    walled.some(({ at }) => x > at.x - 1.5 && x < at.x + 3 && y > at.y + .5 && y < at.y + 4)
  return { height, soft, wide, sunk, lowered }
}
