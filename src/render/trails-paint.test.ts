import { beforeAll, expect, test, vi } from 'vitest'
import { outdoorRegions, physicalMap, withOverland } from '../core/overland'
import { world } from '../data/world'
import { project } from './iso'
import { LandscapeLayout, withCoast } from './landscape-layout'
import { landscapeMix } from './landscape-mix'
import { bleed, density, edge, pixels, span, type Chunk } from './landscape-stream'
import { paintTrails, planTrails, trailLooks } from './trails'

// 只夠 `paintTrails` 用的畫布：像素放在陣列裡，不做重新取樣。
interface Pixels { width: number; height: number; data: Uint8ClampedArray }

function element() {
  const canvas = {
    width: 0, height: 0, data: new Uint8ClampedArray(),
    getContext: () => ({
      drawImage: (source: Pixels) => { canvas.data = source.data.slice() },
      getImageData: () => ({ width: canvas.width, height: canvas.height, data: canvas.data.slice() }),
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: (source: Pixels) => { canvas.data = source.data.slice() },
      canvas,
    }),
  }
  return canvas
}

/** 有明暗花紋的假材質，對位錯開時比得出來。 */
function material(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    const shade = 80 + (i / 4 * 37 + Math.floor(i / 4 / width) * 91) % 120
    data.set([shade, shade - 10, shade - 20, 255], i)
  }
  return { width, height, data } as unknown as HTMLImageElement
}

const images: Record<string, HTMLImageElement> = {}
const outdoors = withOverland(world)
const map = withCoast(outdoors, physicalMap(outdoors, 'town'))
const layout = new LandscapeLayout(outdoors, map)
const mix = (at: Chunk) => landscapeMix(outdoors, at).weights

beforeAll(() => {
  vi.stubGlobal('document', { createElement: element })
  vi.stubGlobal('ImageData', class {})
  images['terrain/trail-paving'] = material(384, 384)
  images['terrain/trail-gravel'] = material(384, 384)
  images['terrain/trail-stones'] = material(256, 96)
})

/** 用區塊的路格鋪路面，畫到左上角在世界像素 (`left`, `top`)、邊長 `size` 的畫布上。石塊貼在固定的世界座標，不在比較範圍。 */
function painted(chunk: Chunk, left = chunk.x - bleed, top = chunk.y - bleed, size = edge) {
  const width = size * density
  const data = new Uint8ClampedArray(width * width * 4)
  const ctx = {
    canvas: { width, height: width },
    getTransform: () => ({ a: density, d: density, e: -left * density, f: -top * density }),
    drawImage: (source: Pixels, ...at: number[]) => {
      if (at.length !== 4) return
      const ox = Math.round((at[0]! - left) * density), oy = Math.round((at[1]! - top) * density)
      for (let y = Math.max(0, -oy); y < Math.min(source.height, width - oy); y++) {
        const from = Math.max(0, -ox), to = Math.min(source.width, width - ox)
        if (to > from) data.set(source.data.subarray((y * source.width + from) * 4, (y * source.width + to) * 4), ((y + oy) * width + ox + from) * 4)
      }
    },
  }
  paintTrails(ctx as unknown as CanvasRenderingContext2D, map, layout.section(chunk).roads, key => images[key]!, mix)
  return data
}

/** 兩塊畫布的同一片世界範圍有幾個像素不同。 */
function differing(a: Uint8ClampedArray, aWidth: number, ax: number, ay: number,
  b: Uint8ClampedArray, bWidth: number, bx: number, by: number, width: number, height: number) {
  let count = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = ((ay + y) * aWidth + ax + x) * 4, j = ((by + y) * bWidth + bx + x) * 4
      // 全透明的像素顏色沒有意義。
      if (!a[i + 3] && !b[j + 3]) continue
      if ([0, 1, 2, 3].some(k => a[i + k] !== b[j + k])) count++
    }
  }
  return count
}

/** 有官道或小徑的區塊。 */
function trailChunks() {
  const chunks = new Map<string, Chunk>()
  for (const r of outdoorRegions(outdoors)) {
    if (!trailLooks[r.id]) continue
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + r.width; x++) {
        const at = project({ x, y }), i = Math.floor(at.x / span), j = Math.floor(at.y / span)
        const key = `${i},${j}`
        if (!chunks.has(key) && planTrails(map, [{ tile: { x, y }, id: r.id, local: { x: 0, y: 0 }, terrain: map.terrain[y]![x]!, owned: true, city: false }]).length) {
          chunks.set(key, { x: i * span, y: j * span })
        }
      }
    }
  }
  return chunks
}

/** 相鄰畫布重疊的那一條（畫布像素）。 */
const overlap = pixels - span * density

test('相鄰區塊畫出來的路面，重疊帶一致', () => {
  const chunks = trailChunks()
  const seams: string[] = []
  let compared = 0
  const cache = new Map<Chunk, Uint8ClampedArray>()
  const of = (chunk: Chunk) => cache.get(chunk) ?? cache.set(chunk, painted(chunk)).get(chunk)!
  for (const chunk of chunks.values()) {
    const i = chunk.x / span, j = chunk.y / span
    const right = chunks.get(`${i + 1},${j}`), down = chunks.get(`${i},${j + 1}`)
    const step = span * density
    if (right) {
      const count = differing(of(chunk), pixels, step, 0, of(right), pixels, 0, 0, overlap, pixels)
      compared++
      if (count) seams.push(`${i},${j} 右 ${count}`)
    }
    if (down) {
      const count = differing(of(chunk), pixels, 0, step, of(down), pixels, 0, 0, pixels, overlap)
      compared++
      if (count) seams.push(`${i},${j} 下 ${count}`)
    }
  }
  expect(compared).toBeGreaterThan(100)
  expect(seams).toEqual([])
}, 120_000)

test('只算畫布範圍的結果，和整段路一起算的相同', () => {
  // 大畫布四周各多一個區塊，同一批地格的路面整段落在裡面。
  const size = span * 3
  const wrong: string[] = []
  const chunks = [...trailChunks().values()].filter((_, i) => i % 4 === 0)
  for (const chunk of chunks) {
    const whole = painted(chunk, chunk.x - span, chunk.y - span, size)
    const inset = (span - bleed) * density
    const count = differing(painted(chunk), pixels, 0, 0, whole, size * density, inset, inset, pixels, pixels)
    if (count) wrong.push(`${chunk.x / span},${chunk.y / span} ${count}`)
  }
  expect(chunks.length).toBeGreaterThan(20)
  expect(wrong).toEqual([])
}, 120_000)
