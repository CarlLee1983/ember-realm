/**
 * 離線烘焙石磚接洞窟的石門框：走道兩側各一根帶柱礎與柱頭的方石柱，沒有楣樑。重跑：node tools/bake-gate-frame.mjs
 * 樣式與高度照工單 19 定案的樣張。座標是門框線上走道第一格的相對格座標。以走道往 +x 走為準描述：跨 SPAN 格寬（+y），洞窟在 +x 那一側。
 */
import { writeFileSync } from 'node:fs'
import { overlapSeam, packAtlas, rasterize } from './bake-lib.mjs'
import { masonry } from './bake-masonry.mjs'

const root = new URL('..', import.meta.url).pathname
const D = 2, SUB = 2, SPAN = 4, SHAFT = 92, TOP = 104
/** 石磚牆高。靠鏡頭那根埋在磚台裡，只烘牆頂以上的半截。 */
const WALL = 56
/** 兩根柱子跨向的範圍：貼著走道兩側的牆格。 */
const posts = [[-1.38, -.52], [SPAN - .48, SPAN + .38]]
/** 沿走道的範圍；靠洞窟那一側多半步，蓋住岩石切齊的斷面。 */
const near = -.4, far = .5

const boxes = posts.flatMap(([y0, y1], second) => [
  { x0: near, x1: far, y0, y1, z0: second ? WALL : 0, z1: SHAFT, part: 'pier' },
  ...second ? [] : [{ x0: near - .06, x1: far + .06, y0: y0 - .06, y1: y1 + .06, z0: 0, z1: 12, part: 'cap' }],
  { x0: near - .08, x1: far + .08, y0: y0 - .08, y1: y1 + .08, z0: SHAFT, z1: TOP, part: 'cap' },
])
const swap = ({ x0, x1, y0, y1, ...rest }) => ({ x0: y0, x1: y1, y0: x0, y1: x1, ...rest })

// 走道沿 y 的門框是同一組方塊對調 x、y；洞窟同樣在座標較大的那一側。
const left = -288, top = -176, width = 512 * D, height = 288 * D
const layers = new Map()
for (const [index, along] of ['x', 'y'].entries()) {
  const cast = masonry({
    boxes: along === 'x' ? boxes : boxes.map(swap), top: TOP,
    key: (x, y) => {
      const second = (along === 'x' ? y : x) < SPAN / 2 ? 0 : 1
      const step = second ? SPAN : -1
      return { key: index * 2 + second, along, dx: along === 'x' ? 0 : step, dy: along === 'x' ? step : 0 }
    },
  })
  const pair = rasterize(cast, { left, top, width, height, scale: D, sub: SUB })
  if (pair.size === 2) overlapSeam(pair.get(index * 2), pair.get(index * 2 + 1), width)
  for (const [key, layer] of pair) layers.set(key, layer)
}
const { crops, atlasWidth, atlasHeight, image } = packAtlas(layers.values(), width)
for (const dir of ['detail', 'illustrations']) writeFileSync(root + 'public/' + dir + '/props/gate-frame.png', image)
process.stdout.write(`gate-frame ${atlasWidth}x${atlasHeight} ${image.length} bytes\n`)
const piece = p => '    ' + JSON.stringify(p).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ').replace(/^\{/, '{ ').replace(/\}$/, ' }') + ','
const list = along => crops.filter(crop => crop.along === along).sort((a, b) => a.dx + a.dy - b.dx - b.dy)
  .map(({ dx, dy, u, v, w, h, x0, y0 }) => '  ' + piece({ dx, dy, u, v, w, h, x: x0 / D + left, y: y0 / D + top })).join('\n')
writeFileSync(root + 'src/data/gate-frame-art.ts', `// 由 tools/bake-gate-frame.mjs 產生，不要手改。

/** 圖檔像素對世界像素的倍率。 */
export const gateFrameArtScale = ${D}

/** 門框依走道走向分兩組：每一片在圖集內的範圍（u、v、w、h）、相對走道第一格格心的位置（x、y），與它立在哪一個牆格（dx、dy）。 */
export const gateFrameArt = {
  /** 走道寬幾格。 */
  span: ${SPAN},
  pieces: {
    x: [
${list('x')}
    ],
    y: [
${list('y')}
    ],
  },
} as const
`)
