/**
 * 離線烘焙封印地庫首領房的石拱門。重跑：node tools/bake-boss-arch.mjs
 * 石面取自 dungeon-masonry，砌縫、拱圈石與受光都在這裡算。兩側的牆用遊戲自己的牆，拱門只畫門樓、壁柱與簷石。
 * 座標是開口最左一格的相對格座標（拱門所在的那一排 y = 0），z 是螢幕像素；切片依欄分開，遊戲才能讓角色依深度進出拱門。
 */
import { writeFileSync } from 'node:fs'
import { clamp, hash, overlapSeam, packAtlas, rasterize, smooth } from './bake-lib.mjs'
import { masonry, mod } from './bake-masonry.mjs'

const root = new URL('..', import.meta.url).pathname
const D = 2, SUB = 2
/** 開口 SPAN 格寬：x = -.5 到 SPAN - .5。起拱高、拱高與門樓高照工單 19 定案的樣張。 */
const SPAN = 4, middle = (SPAN - 1) / 2, half = SPAN / 2, SPRING = 70, RISE = 48, TOP = 136, CORNICE = 148
const RING = 1.34, VOUSSOIRS = 13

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
/** 牆燈在壁柱正面，烘焙時一起打暖光；遊戲把燈座掛在同樣的位置。 */
const lamps = [{ x: -.96, y: .8, z: 56 }, { x: SPAN - .04, y: .8, z: 56 }]

const cast = masonry({
  boxes, lamps, top: CORNICE, hollow: inArch,
  key: x => {
    const column = clamp(Math.floor(x + .5 - 1e-6), -1, SPAN)
    return { key: column, dx: column, dy: 0 }
  },
  // 拱圈石。
  face(light, { x, z, box, up, east, west }) {
    const u = (x - middle) / half, dz = z - SPRING
    const ring = dz > 0 ? Math.hypot(u, dz / RISE) : Math.abs(u)
    if (box.part !== 'gate' || up || east || west || ring < 1 || ring >= RING || z <= SPRING - 2) return
    const angle = Math.atan2(Math.max(dz, 0) / RISE, u) / Math.PI * VOUSSOIRS
    const part = Math.floor(angle), joint = mod(angle, 1)
    const key = part === Math.floor(VOUSSOIRS / 2)
    light *= joint < .09 || ring > RING - .05 ? .46 : (key ? 1.6 : 1.18 + .3 * hash(part, 3)) * (joint > .82 ? 1.18 : 1)
    if (ring < 1.05) light *= 1.3
    return light
  },
  // 門洞內側與拱底壓暗，做出厚度。
  inner: ({ x, y, z, box, up, east }) => box.part === 'gate' && y < .46 && (inArch(x + .08, z) && east || inArch(x, z - 3) && !up) ? .45 + .3 * smooth(-.5, .5, y) : 1,
})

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
