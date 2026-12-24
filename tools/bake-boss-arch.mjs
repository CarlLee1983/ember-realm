/**
 * 離線烘焙封印地庫首領房的石拱門。重跑：node tools/bake-boss-arch.mjs
 * 石面取自 dungeon-masonry，砌縫、拱圈石與受光都在這裡算。兩側的牆用遊戲自己的牆，拱門只畫門樓、壁柱與簷石。
 * 座標是開口最左一格的相對格座標（拱門所在的那一排 y = 0），z 是螢幕像素；切片依欄分開，遊戲才能讓角色依深度進出拱門。
 */
import { writeFileSync } from 'node:fs'
import { clamp, hash, overlapSeam, packAtlas, rasterize, smooth, tiled } from './bake-lib.mjs'
import { readPng } from './png.mjs'

const root = new URL('..', import.meta.url).pathname
const D = 2, SUB = 2
/** 開口 SPAN 格寬：x = -.5 到 SPAN - .5。起拱高、拱高與門樓高照工單 19 定案的樣張。 */
const SPAN = 4, middle = (SPAN - 1) / 2, half = SPAN / 2, SPRING = 70, RISE = 48, TOP = 136, CORNICE = 148
const RING = 1.34, VOUSSOIRS = 13

const texel = tiled(readPng(root + 'public/detail/props/dungeon-masonry.png'))
const noise = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy)
  return (hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx) * (1 - fy) + (hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx) * fy
}

const inArch = (x, z) => {
  const u = (x - middle) / half
  return Math.abs(u) < 1 && z < SPRING + RISE * Math.sqrt(1 - u * u)
}

const boxes = [
  { x0: -1.5, x1: SPAN + .5, y0: -.5, y1: .5, z0: 0, z1: TOP, part: 'gate', hole: true },
  // 兩座拱腳前的壁柱、柱礎與柱頭。
  ...[[-1.35, -.58], [SPAN - .42, SPAN + .35]].flatMap(([x0, x1]) => [
    { x0, x1, y0: .45, y1: .72, z0: 0, z1: 122, part: 'pier' },
    { x0: x0 - .08, x1: x1 + .08, y0: .45, y1: .82, z0: 0, z1: 13, part: 'cap' },
    { x0: x0 - .08, x1: x1 + .08, y0: .45, y1: .82, z0: SPRING - 4, z1: SPRING + 6, part: 'cap' },
  ]),
  { x0: -1.58, x1: SPAN + .58, y0: -.55, y1: .72, z0: TOP, z1: CORNICE, part: 'cornice' },
]
const boxAt = (x, y, z) => {
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i]
    if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1 && !(b.hole && inArch(x, z))) return b
  }
}
const solid = (x, y, z) => !!boxAt(x, y, z)

/** 牆燈在壁柱正面，烘焙時一起打暖光；遊戲把燈座掛在同樣的位置。 */
const lamps = [{ x: -.96, y: .8, z: 56 }, { x: SPAN - .04, y: .8, z: 56 }]

const mod = (v, m) => ((v % m) + m) % m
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

function shade(x, y, z, box) {
  const e = .04
  const up = !solid(x, y, z + 1.6)
  const east = !up && !solid(x + e, y, z), west = !up && !east && !solid(x - e, y, z)
  const u = (x - middle) / half, dz = z - SPRING
  const ring = dz > 0 ? Math.hypot(u, dz / RISE) : Math.abs(u)
  const onRing = box.part === 'gate' && !up && !east && !west && ring >= 1 && ring < RING && z > SPRING - 2
  // 石面貼圖沿三個方向取樣；密度和遊戲的磚牆相近。
  const along = east || west ? y * 32 : x * 32
  let [r, g, b] = up ? texel(x * 170 + 37, y * 170 + 91) : texel(along * 5.4, -z * 5.4)
  let light = up ? 1.12 : east ? .66 : west ? .48 : .9
  if (onRing) {
    const angle = Math.atan2(Math.max(dz, 0) / RISE, u) / Math.PI * VOUSSOIRS
    const part = Math.floor(angle), joint = mod(angle, 1)
    const key = part === Math.floor(VOUSSOIRS / 2)
    light *= joint < .09 || ring > RING - .05 ? .46 : (key ? 1.6 : 1.18 + .3 * hash(part, 3)) * (joint > .82 ? 1.18 : 1)
    if (ring < 1.05) light *= 1.3
  } else if (up) {
    light *= mod(x * 32, 23) < 1.2 || mod(y * 32, 23) < 1.2 ? .62 : .9 + .2 * hash(Math.floor(x * 32 / 23), Math.floor(y * 32 / 23))
  } else {
    light *= box.part === 'cap' || box.part === 'cornice' ? 1.14 * ashlar(along, z + 200, 40, 14) : ashlar(along, z + 200, 26, 14)
  }
  // 粗糙的石皮：大小兩層起伏，石面才不平。
  light *= 1 + (noise(along * .22 + y * 7, z * .22) - .5) * .34 + (noise(along * .8, z * .8 + x * 9) - .5) * .2
  // 頂緣受光、牆腳沉入陰影。
  if (!up && !solid(x, y, z + 2.4)) light *= 1.4
  if (!up) light *= .5 + .5 * smooth(0, 28, z)
  // 門洞內側與拱底壓暗，做出厚度。
  if (box.part === 'gate' && y < .46 && (inArch(x + e * 2, z) && east || inArch(x, z - 3) && !up)) light *= .45 + .3 * smooth(-.5, .5, y)
  let warm = 0
  for (const lamp of lamps) {
    const dd = (lamp.x - x) ** 2 + (lamp.y - y) ** 2 + ((lamp.z - z) / 38) ** 2
    warm += .55 / (1 + dd * 2.4)
  }
  return [r * (light * .98 + warm), g * (light + warm * .6), b * (light * 1.12 + warm * .26)].map(v => clamp(v, 0, 255))
}

/** 一條視線由高往低找第一個實心點。 */
function cast(sx, sy) {
  const a = sx / 32
  const at = z => { const sum = (sy + z) / 16; return [(sum + a) / 2, (sum - a) / 2] }
  for (let z = CORNICE + 1; z > 0; z -= 1) {
    let [x, y] = at(z)
    const box = boxAt(x, y, z)
    if (!box) continue
    let lo = z, hi = z + 1
    for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2, [mx, my] = at(m); if (solid(mx, my, m)) lo = m; else hi = m }
    ;[x, y] = at(lo)
    const column = clamp(Math.floor(x + .5 - 1e-6), -1, SPAN)
    return { key: column, dx: column, dy: 0, color: shade(x, y, lo, boxAt(x, y, lo) ?? box) }
  }
  return null
}

const left = -128, top = -200, width = 320 * D, height = 300 * D
const layers = rasterize(cast, { left, top, width, height, scale: D, sub: SUB })
const columns = [...layers.keys()].sort((a, b) => b - a)
for (const column of columns) if (layers.has(column - 1)) overlapSeam(layers.get(column - 1), layers.get(column), width)

const { crops, atlasWidth, atlasHeight, image } = packAtlas(layers.values(), width)
for (const dir of ['detail', 'illustrations']) writeFileSync(root + 'public/' + dir + '/props/boss-arch.png', image)
process.stdout.write(`boss-arch ${atlasWidth}x${atlasHeight} ${image.length} bytes\n`)
const piece = p => '    ' + JSON.stringify(p).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ').replace(/^\{/, '{ ').replace(/\}$/, ' }') + ','
writeFileSync(root + 'src/data/boss-arch-art.ts', `// 由 tools/bake-boss-arch.mjs 產生，不要手改。

/** 圖檔像素對世界像素的倍率。 */
export const bossArchArtScale = ${D}

/** 每一片在圖集內的範圍（u、v、w、h）、相對開口最左一格格心的位置（x、y），與它跟著哪一欄的深度（dx）。 */
export const bossArchArt = {
  width: ${atlasWidth}, height: ${atlasHeight},
  /** 開口寬幾格。 */
  span: ${SPAN},
  /** 兩盞牆燈：相對開口最左一格的格座標與離地像素。 */
  lamps: [
${lamps.map(piece).join('\n')}
  ],
  pieces: [
${crops.sort((a, b) => a.dx - b.dx).map(({ dx, u, v, w, h, x0, y0 }) => piece({ dx, u, v, w, h, x: x0 / D + left, y: y0 / D + top })).join('\n')}
  ],
} as const
`)
