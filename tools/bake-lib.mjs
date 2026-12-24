/** 離線烘焙腳本共用的取樣函式與 PNG 讀寫。 */
import { readFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const hash = (x, y) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }

export function readPng(path) {
  const file = readFileSync(path), idat = []
  let w = 0, h = 0, n = 4
  for (let p = 8; p < file.length;) {
    const length = file.readUInt32BE(p), type = file.toString('ascii', p + 4, p + 8), data = file.subarray(p + 8, p + 8 + length)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); n = data[9] === 6 ? 4 : 3
      if (data[8] !== 8 || data[12] || (data[9] !== 2 && data[9] !== 6)) throw new Error('只讀 8 位元 RGB/RGBA：' + path)
    }
    if (type === 'IDAT') idat.push(data)
    p += 12 + length
  }
  const raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * n), s = w * n
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (s + 1)]
    for (let i = 0; i < s; i++) {
      const a = i >= n ? px[y * s + i - n] : 0, b = y ? px[(y - 1) * s + i] : 0, c = y && i >= n ? px[(y - 1) * s + i - n] : 0
      const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c)
      const guess = filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0
      px[y * s + i] = (raw[y * (s + 1) + 1 + i] + guess) & 255
    }
  }
  return { w, h, n, px }
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = bytes => { let c = 0xffffffff; for (const v of bytes) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
export function png(w, h, rgba) {
  const raw = Buffer.alloc(h * (w * 4 + 1)), s = w * 4
  for (let y = 0; y < h; y++) {
    raw[y * (s + 1)] = 2
    for (let i = 0; i < s; i++) raw[y * (s + 1) + 1 + i] = (rgba[y * s + i] - (y ? rgba[(y - 1) * s + i] : 0)) & 255
  }
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0); out.write(type, 4); data.copy(out, 8)
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length)
    return out
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

/** 石面貼圖的取樣器：座標超出圖片就環繞。 */
export const tiled = stone => (u, v) => {
  const wrap = (a, size) => ((Math.floor(a) % size) + size) % size
  const i = (wrap(v, stone.h) * stone.w + wrap(u, stone.w)) * stone.n
  return [stone.px[i], stone.px[i + 1], stone.px[i + 2]]
}

/**
 * 逐像素超取樣 cast(世界 x, 世界 y)，回傳以 key 分層的像素；cast 回傳 { key, color, ...層的屬性 } 或 null。
 * 邊緣像素歸給佔最多取樣的那一層，避免兩層各半透明而露出地面。
 */
export function rasterize(cast, { left, top, width, height, scale, sub }) {
  const layers = new Map()
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const hits = []
    for (let n = 0; n < sub * sub; n++) {
      const hit = cast(left + (i + (n % sub + .5) / sub) / scale, top + (j + (Math.floor(n / sub) + .5) / sub) / scale)
      if (hit) hits.push(hit)
    }
    if (!hits.length) continue
    // 畫到邊緣代表外面還有東西被裁掉。
    if (i === 0 || j === 0 || i === width - 1 || j === height - 1) throw new Error(`幾何碰到畫布邊緣：世界座標 (${left + i / scale}, ${top + j / scale})，放寬畫布再烘`)
    const count = key => hits.filter(hit => hit.key === key).length
    const { key, color: _, ...owner } = hits.reduce((best, hit) => count(hit.key) > count(best.key) ? hit : best)
    let layer = layers.get(key)
    if (!layer) layers.set(key, layer = { ...owner, pixels: new Map() })
    const color = [0, 1, 2].map(c => hits.reduce((sum, hit) => sum + hit.color[c], 0) / hits.length)
    layer.pixels.set(j * width + i, [...color, 255 * hits.length / (sub * sub)])
  }
  return layers
}

/**
 * 右片向左重疊兩欄：縮放取樣時切片邊緣會混到透明。右片畫在右側牆格上面，左片畫在它底下，
 * 所以重疊只能由右片往左伸；伸錯邊，交界處會透出右側那面牆。pixels 以「列 × width + 欄」為鍵。
 */
export function overlapSeam(left, right, width) {
  const seam = [...right.pixels.keys()].filter(k => left.pixels.get(k - 1)?.[3] === 255)
  for (const k of seam) {
    for (const at of [k - 1, k - 2]) if (left.pixels.has(at)) right.pixels.set(at, left.pixels.get(at))
  }
}

/** 把各層的像素裁成最小矩形、由高到矮排進固定寬度的圖集；回傳的 crops 帶原圖位置（x0、y0）與圖集位置（u、v）。 */
export function packAtlas(layers, width) {
  const crops = [...layers].map(layer => {
    const xs = [...layer.pixels.keys()].map(k => k % width), ys = [...layer.pixels.keys()].map(k => Math.floor(k / width))
    const x0 = Math.min(...xs), y0 = Math.min(...ys)
    return { ...layer, x0, y0, w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1 }
  }).sort((a, b) => b.h - a.h || a.dx - b.dx || a.dy - b.dy)
  const atlasWidth = 512
  let u = 0, v = 0, row = 0
  for (const crop of crops) {
    if (u + crop.w > atlasWidth) { u = 0; v += row + 2; row = 0 }
    crop.u = u; crop.v = v; u += crop.w + 2; row = Math.max(row, crop.h)
  }
  const atlasHeight = v + row
  const data = new Uint8Array(atlasWidth * atlasHeight * 4)
  for (const crop of crops) for (const [k, value] of crop.pixels) {
    const i = k % width - crop.x0 + crop.u, j = Math.floor(k / width) - crop.y0 + crop.v
    data.set(value.map(Math.round), (j * atlasWidth + i) * 4)
  }
  return { crops, atlasWidth, atlasHeight, image: png(atlasWidth, atlasHeight, data) }
}
