/**
 * 離線烘焙嵌進牆裡的上下樓石階。重跑：node tools/bake-stairwells.mjs
 * 只取用 dungeon-masonry 石面，只畫拱圈、門柱、洞內與石階，其餘牆面留透明露出遊戲自己的牆，所以石磚牆或岩壁上都成立。
 * 座標是樓口左上格的相對格座標，z 是螢幕像素；切片依格子分開，遊戲才能讓牆與角色依深度互相遮擋。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'

const root = new URL('..', import.meta.url).pathname
/** WALL 是內牆高度，門洞不超出它。 */
const D = 2, SUB = 2, WALL = 56
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const hash = (x, y) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }

function readPng(path) {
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
function png(w, h, rgba) {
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

const stone = readPng(root + 'public/detail/props/dungeon-masonry.png')
const texel = (u, v) => {
  const wrap = (a, size) => ((Math.floor(a) % size) + size) % size
  const i = (wrap(v, stone.h) * stone.w + wrap(u, stone.w)) * stone.n
  return [stone.px[i], stone.px[i + 1], stone.px[i + 2]]
}

/** 石階口兩側的 x。 */
const pit = [-.24, 1.24]

/** 拱圈石以門洞邊緣為 1、往外遞增；起拱線以下只看水平距離。 */
const ringAt = (s, x, z) => {
  const u = (x - middle) / half, dz = z - s.spring
  return dz > 0 ? Math.hypot(u, dz / s.rise) : Math.abs(u)
}
const ringWidth = 1.34

/** 門洞：兩側門柱中間的半寬（格）、起拱高與拱高（像素）。 */
const half = .72, middle = .5
const archTop = (x, spring, rise) => {
  const u = (x - middle) / half
  return Math.abs(u) < 1 ? spring + rise * Math.sqrt(1 - u * u) : -Infinity
}

function scene(kind) {
  const down = kind === 'down'
  const spring = down ? 24 : 30, rise = down ? 20 : 18
  const front = down ? 2.5 : .5, back = -1.42
  const boxes = [
    // 背後兩格牆：中間挖拱洞，後壁留一層。
    // 地面以下的洞要和石階口一樣寬，窄一點就留下一條沒有東西可畫的透明直縫。
    { x0: -.5, x1: 1.5, y0: -1.5, y1: -.5, z0: -60, z1: WALL, part: 'gate',
      hole: (x, y, z) => y > back && (z < archTop(x, spring, rise) || (z <= 0 && x > pit[0] && x < pit[1])) },
    ...[[-.5, -.24], [1.24, 1.5]].flatMap(([x0, x1]) => [
      { x0, x1, y0: -.5, y1: -.34, z0: 0, z1: spring + 4, part: 'jamb' },
      { x0, x1, y0: -.5, y1: -.28, z0: 0, z1: 9, part: 'cap' },
      { x0, x1, y0: -.5, y1: -.28, z0: spring - 3, z1: spring + 6, part: 'cap' },
      // 石階兩側的緣石。
      { x0, x1, y0: -.34, y1: down ? 2.34 : .3, z0: 0, z1: down ? 6 : 10, part: 'kerb' },
    ]),
  ]
  const steps = down ? 7 : 8
  /** 石階面的高度；沒有石階的地面是 0。 */
  const ground = (x, y) => {
    if (x <= pit[0] || x >= pit[1]) return 0
    if (y >= front || y < back) return 0
    const along = (front - y) / (front - back)
    const step = Math.min(steps, Math.floor(along * steps) + 1)
    return down ? -step * 6 : step * 3.4 - 1
  }
  const boxAt = (x, y, z) => {
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i]
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1 && !b.hole?.(x, y, z)) return b
    }
  }
  const stepAt = (x, y, z) => z < ground(x, y)
  const solid = (x, y, z) => !!boxAt(x, y, z) || stepAt(x, y, z)
  return { down, spring, rise, front, back, boxAt, ground, solid, steps }
}

/** wallFront 是視線從牆面前方撞上背後那格牆的正面。 */
function shade(s, x, y, z, wallFront) {
  const box = s.boxAt(x, y, z)
  const e = .04
  const up = !s.solid(x, y, z + 1.6)
  const east = !up && !s.solid(x + e, y, z), west = !up && !east && !s.solid(x - e, y, z)
  const facing = up ? 1.08 : east ? .68 : west ? .5 : .9
  // 石面貼圖沿三個方向取樣；密度和遊戲的磚牆相近。
  const k = 150
  let [r, g, b] = up ? texel(x * k + 37, y * k + 91) : east || west ? texel(y * k, -z * 4.6) : texel(x * k, -z * 4.6)
  let light = facing
  // 洞內指石階、側壁與後壁；拱圈正面與門柱不算。
  const inside = x > -.3 && x < 1.3 && y < s.front && y >= s.back - .2 && z < s.spring + s.rise + 1 &&
    (!box || (box.part === 'gate' && !wallFront))
  const mortar = v => ((v % 1) + 1) % 1
  if (box) {
    if (box.part === 'gate') {
      const u = (x - middle) / half, dz = z - s.spring, ring = ringAt(s, x, z)
      if (!up && ring >= 1 && ring < ringWidth && z > 0) {
        // 拱圈的楔形石：逐塊明暗，中央一塊是拱心石。
        const angle = Math.atan2(Math.max(dz, 0) / s.rise, u) / Math.PI * 9
        light *= mortar(angle) < .1 || ring > ringWidth - .07 ? .5 : Math.floor(angle) === 4 ? 1.35 : 1.08 + .12 * hash(Math.floor(angle), 3)
      } else if (!up && (mortar((z + 200) / 13) < .1 || mortar(x * 1.45 + Math.floor((z + 200) / 13) * .5) < .045)) light *= .55
    } else {
      // 矮牆的頂面迎光，壓暗才不會比旁邊的牆搶眼。
      if (box.part === 'kerb') light *= .66
      if (!up && box.part === 'jamb' && mortar((z + 200) / 13) < .1) light *= .55
      if (up && (mortar(x * 1.5) < .05 || mortar(y * 2.6) < .07)) light *= .6
    }
    if (!up && !s.solid(x, y, z + 2.4)) light *= 1.2
    if (!up) light *= .55 + .45 * smooth(0, 22, z)
  }
  if (!box) {
    // 石階：踏面前緣受光，立面壓暗，兩側靠緣石處有陰影。
    const along = clamp((s.front - y) / (s.front - s.back)), part = (along * s.steps) % 1
    const across = clamp(Math.min(x + .24, 1.24 - x) / .3)
    light = (up ? .72 + .5 * (part < .16 ? 1 : part * .25) : .34) * (.6 + .4 * across)
    if (!s.down) light *= 1 - .62 * smooth(.55, 1, along)
  }
  // 門洞裡面：下樓往黑暗收，上樓的盡頭透出一點冷光。
  if (inside) {
    // 下樓只看走了多深，石階、側壁與門洞內側一起連續變黑；上樓的內側保留石階。
    const depth = smooth(-.45, s.back, y)
    if (s.down) light *= 1 - .985 * smooth(.2, .72, (s.front - y) / (s.front - s.back))
    else light *= 1 - (up ? .93 : .75) * depth
    if (y < s.back + .06 && box) {
      if (s.down) return [2, 2, 3]
      const glow = smooth(30, s.spring + s.rise, z) * (1 - smooth(.25, .72, Math.abs(x - middle)))
      return [8 + 62 * glow, 10 + 86 * glow, 18 + 118 * glow]
    }
  }
  return [r, g, b].map(v => clamp(v * light, 0, 255))
}

/** 一條視線由高往低找第一個實心點；平地本身交給遊戲的地磚，只回傳石階與石造物件。 */
function cast(s, sx, sy) {
  const a = sx / 32
  const at = z => { const sum = (sy + z) / 16; return [(sum + a) / 2, (sum - a) / 2] }
  for (let z = WALL + 2; z >= -70; z -= 1) {
    let [x, y] = at(z)
    if (!s.solid(x, y, z) && z > 0) continue
    if (z <= 0 && !s.solid(x, y, z)) {
      // 穿過平地高度而沒進石階口：這一點是一般地面。
      if (s.ground(x, y) === 0) return null
      continue
    }
    let lo = z, hi = z + 1
    for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2, [mx, my] = at(m); if (s.solid(mx, my, m)) lo = m; else hi = m }
    // 視線是從石階口上方鑽進側壁時，實心點緊貼地面高度，但不是地面。
    const [airX, airY] = at(hi)
    ;[x, y] = at(lo)
    if (!s.boxAt(x, y, lo) && Math.abs(lo) < .6 && s.ground(airX, airY) === 0) return null
    const box = s.boxAt(x, y, lo)
    // 只看命中點的 y 分不出正面與緊貼正面的洞壁，要看撞上前的那一點在不在牆面前方。
    const wallFront = box?.part === 'gate' && airY > -.5
    // 牆頂與拱圈外的牆面留給遊戲的牆。
    if (box?.part === 'gate' && (lo > WALL - 1 || (wallFront && (lo <= 0 || ringAt(s, x, lo) >= ringWidth)))) return null
    // 門洞貼在牆面上，依視線穿過牆面的位置分給左右兩格，才不會被鄰格的牆蓋掉。
    const layer = box && box.part !== 'kerb' ? 'cell' : !s.down && lo > 0 ? 'cell' : 'floor'
    const dy = layer === 'floor' ? 0 : box && box.part !== 'kerb' ? -1 : y < -.5 ? -1 : 0
    const cx = (dy < 0 ? sx < 32 : x < middle) ? 0 : 1
    return { key: layer === 'floor' ? 'floor' : cx + ',' + dy, layer, dx: layer === 'floor' ? 0 : cx, dy, color: shade(s, x, y, lo, wallFront) }
  }
  return null
}

function bake(kind) {
  const s = scene(kind)
  const left = -128, top = -160, width = 256 * D, height = 272 * D
  const layers = new Map()
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const hits = []
    for (let n = 0; n < SUB * SUB; n++) {
      const hit = cast(s, left + (i + (n % SUB + .5) / SUB) / D, top + (j + (Math.floor(n / SUB) + .5) / SUB) / D)
      if (hit) hits.push(hit)
    }
    if (!hits.length) continue
    // 邊緣像素歸給佔最多取樣的那一層，避免兩層各半透明而露出地面。
    const count = key => hits.filter(hit => hit.key === key).length
    const owner = hits.reduce((best, hit) => count(hit.key) > count(best.key) ? hit : best)
    let layer = layers.get(owner.key)
    if (!layer) layers.set(owner.key, layer = { layer: owner.layer, dx: owner.dx, dy: owner.dy, pixels: new Map() })
    const color = [0, 1, 2].map(c => hits.reduce((sum, hit) => sum + hit.color[c], 0) / hits.length)
    layer.pixels.set(j * width + i, [...color, 255 * hits.length / (SUB * SUB)])
  }
  // 右片向左重疊兩欄：縮放取樣時切片邊緣會混到透明。右片畫在右側牆格上面，左片畫在它底下，
  // 所以重疊只能由右片往左伸；伸錯邊，交界處會透出右側那面牆。
  for (const [key, right] of layers) {
    const left = key.startsWith('1,') && layers.get('0' + key.slice(1))
    if (!left) continue
    const seam = [...right.pixels.keys()].filter(k => left.pixels.get(k - 1)?.[3] === 255)
    for (const k of seam) {
      for (const at of [k - 1, k - 2]) if (left.pixels.has(at)) right.pixels.set(at, left.pixels.get(at))
    }
  }
  // 貼地層墊到其他片底下兩像素：兩片只靠相接時，縮放取樣讓雙方的邊緣都半透明，交界會透出地磚。
  const floor = layers.get('floor')
  if (floor) {
    const own = new Set(floor.pixels.keys())
    const near = k => [-2, -1, 0, 1, 2].some(dy => [-2, -1, 0, 1, 2].some(dx => own.has(k + dy * width + dx)))
    for (const layer of layers.values()) {
      if (layer === floor) continue
      for (const [k, value] of layer.pixels) if (value[3] === 255 && !own.has(k) && near(k)) floor.pixels.set(k, value)
    }
  }
  const crops = [...layers.values()].map(layer => {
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
  const image = png(atlasWidth, atlasHeight, data)
  for (const dir of ['detail', 'illustrations']) writeFileSync(root + 'public/' + dir + '/props/stairwell-' + kind + '.png', image)
  console.log(kind, atlasWidth + 'x' + atlasHeight, image.length + ' bytes')
  return {
    width: atlasWidth, height: atlasHeight,
    pieces: crops.map(({ layer, dx, dy, u, v, w, h, x0, y0 }) => ({ layer, dx, dy, u, v, w, h, x: x0 / D + left, y: y0 / D + top })),
  }
}

const art = { down: bake('down'), up: bake('up') }
const piece = p => '      ' + JSON.stringify(p).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,/g, ', ').replace(/^\{/, '{ ').replace(/\}$/, ' }') + ','
writeFileSync(root + 'src/data/stairwell-art.ts', `// 由 tools/bake-stairwells.mjs 產生，不要手改。
import type { StairwellPiece } from './stairwell-piece'

/** 圖檔像素對世界像素的倍率。 */
export const stairwellArtScale = ${D}

export const stairwellArt: Readonly<Record<'down' | 'up', { readonly width: number; readonly height: number; readonly pieces: readonly StairwellPiece[] }>> = {
${Object.entries(art).map(([kind, a]) => `  ${kind}: {
    width: ${a.width}, height: ${a.height},
    pieces: [
${a.pieces.map(piece).join('\n')}
    ],
  },`).join('\n')}
}
`)
