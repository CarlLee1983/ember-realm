/**
 * 石造物件（拱門、門框）的離線受光與取樣：方塊堆成的幾何，石面取自 dungeon-masonry。
 * 座標是格座標，z 是螢幕像素。
 */
import { clamp, hash, smooth, tiled } from './bake-lib.mjs'
import { readPng } from './png.mjs'

const texel = tiled(readPng(new URL('../public/detail/props/dungeon-masonry.png', import.meta.url).pathname))
const noise = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy)
  return (hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx) * (1 - fy) + (hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx) * fy
}

export const mod = (v, m) => ((v % m) + m) % m
/** 一塊方石：逐塊明暗、砌縫、上緣受光、下緣背光，邊角帶缺損。u 沿牆面，v 是高度（像素）。 */
function ashlar(u, v, length, course) {
  const row = Math.floor(v / course)
  const along = u + mod(row, 2) * length / 2 + hash(row, 5) * 5
  const inX = mod(along, length), inY = mod(v, course)
  const chip = (noise(u * .55, v * .55) - .5) * 1.6
  if (inY + chip < 1.2 || inX + chip < 1.2) return .5
  const block = .86 + .3 * hash(Math.floor(along / length), row)
  return block * (inY > course - 2.6 ? 1.22 : inY < 3 ? .84 : 1)
}

/**
 * boxes 由後往前蓋過；part 是 'cap'、'cornice' 的用較寬的石塊。hole: true 的方塊在 hollow(x, z) 處挖空。
 * lamps 打暖光。face(light, hit) 可換掉某些面的紋理，回傳新的亮度；inner(hit) 回傳額外的壓暗倍率。
 * key(x, y, box) 決定這個點歸哪一張切片，回傳 { key, ...切片屬性 }。top 是最高點。
 */
export function masonry({ boxes, top, key, hollow = () => false, lamps = [], face, inner }) {
  const boxAt = (x, y, z) => {
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i]
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1 && !(b.hole && hollow(x, z))) return b
    }
  }
  const solid = (x, y, z) => !!boxAt(x, y, z)

  function shade(x, y, z, box) {
    const e = .04
    const up = !solid(x, y, z + 1.6)
    const east = !up && !solid(x + e, y, z), west = !up && !east && !solid(x - e, y, z)
    const hit = { x, y, z, box, up, east, west, solid }
    // 石面貼圖沿三個方向取樣；密度和遊戲的磚牆相近。
    const along = east || west ? y * 32 : x * 32
    let [r, g, b] = up ? texel(x * 170 + 37, y * 170 + 91) : texel(along * 5.4, -z * 5.4)
    let light = up ? 1.12 : east ? .66 : west ? .48 : .9
    const replaced = face?.(light, hit)
    if (replaced !== undefined) light = replaced
    else if (up) {
      light *= mod(x * 32, 23) < 1.2 || mod(y * 32, 23) < 1.2 ? .62 : .9 + .2 * hash(Math.floor(x * 32 / 23), Math.floor(y * 32 / 23))
    } else {
      light *= box.part === 'cap' || box.part === 'cornice' ? 1.14 * ashlar(along, z + 200, 40, 14) : ashlar(along, z + 200, 26, 14)
    }
    // 粗糙的石皮：大小兩層起伏，石面才不平。
    light *= 1 + (noise(along * .22 + y * 7, z * .22) - .5) * .34 + (noise(along * .8, z * .8 + x * 9) - .5) * .2
    // 頂緣受光、牆腳沉入陰影。
    if (!up && !solid(x, y, z + 2.4)) light *= 1.4
    if (!up) light *= .5 + .5 * smooth(0, 28, z)
    if (inner) light *= inner(hit)
    let warm = 0
    for (const lamp of lamps) {
      const dd = (lamp.x - x) ** 2 + (lamp.y - y) ** 2 + ((lamp.z - z) / 38) ** 2
      warm += .55 / (1 + dd * 2.4)
    }
    return [r * (light * .98 + warm), g * (light + warm * .6), b * (light * 1.12 + warm * .26)].map(v => clamp(v, 0, 255))
  }

  /** 一條視線由高往低找第一個實心點。 */
  return function cast(sx, sy) {
    const a = sx / 32
    const at = z => { const sum = (sy + z) / 16; return [(sum + a) / 2, (sum - a) / 2] }
    for (let z = top + 1; z > 0; z -= 1) {
      let [x, y] = at(z)
      const box = boxAt(x, y, z)
      if (!box) continue
      let lo = z, hi = z + 1
      for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2, [mx, my] = at(m); if (solid(mx, my, m)) lo = m; else hi = m }
      ;[x, y] = at(lo)
      return { ...key(x, y, box), color: shade(x, y, lo, boxAt(x, y, lo) ?? box) }
    }
    return null
  }
}
