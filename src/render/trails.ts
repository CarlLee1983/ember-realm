import { terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import type { LandscapeSection } from './landscape-layout'
import { project, TILE } from './iso'

type Kind = 'road' | 'path'
type Tone = readonly [r: number, g: number, b: number]
type Fill = 'paving' | 'gravel' | 'wear'
/** 一層鋪面：手繪材質（`wear` 是不帶紋理的磨白色）染成 `tone`，`patch` 是斷續露出底下地表的程度。 */
interface Coat {
  readonly fill: Fill; readonly tone: Tone; readonly opacity: number; readonly patch: number
  /** 半寬與羽化寬度，單位是格。 */
  readonly width: number; readonly feather: number
}
/** 由下往上鋪，最後一層是路面本身。 */
type Coats = readonly Coat[]
interface TrailLook { readonly road: Coats; readonly path: Coats; readonly stones: Tone }

/** 官道：路面下墊一圈向草土淡出的夯土，上面是舊鋪石。 */
const paved = (stone: Tone, soil: Tone): Coats => [
  { fill: 'gravel', tone: soil, opacity: .72, patch: .2, width: .92, feather: .5 },
  { fill: 'paving', tone: stone, opacity: 1, patch: 0, width: .6, feather: .14 },
]
/** 小徑：踩實的碎石土，路面約半格到七成格寬，外緣漸淡、中間有斷續磨損。 */
const trodden = (soil: Tone): Coats => [{ fill: 'gravel', tone: soil, opacity: .94, patch: .26, width: .36, feather: .34 }]

// 色調取自各地貌的地表色再拉開明暗：深底鋪淺色、淺底鋪深色。
const meadow: TrailLook = {
  road: paved([162, 148, 114], [126, 106, 66]),
  path: trodden([156, 126, 80]),
  stones: [146, 134, 104],
}
const rust: TrailLook = {
  road: paved([170, 146, 122], [146, 96, 66]),
  path: trodden([176, 132, 92]),
  stones: [158, 130, 104],
}

/** 有官道或小徑的戶外野外圖；據點街道與室內樓層照舊用地磚疊印。 */
export const trailLooks: Readonly<Record<string, TrailLook>> = {
  field: meadow,
  highlands: {
    road: paved([156, 138, 108], [138, 112, 72]),
    path: trodden([134, 106, 72]),
    stones: [140, 124, 94],
  },
  marsh: {
    road: paved([146, 142, 116], [106, 100, 72]),
    path: trodden([142, 130, 98]),
    stones: [122, 120, 96],
  },
  wastes: rust,
  'wastes-west': { ...rust, road: paved([164, 154, 136], [136, 102, 82]) },
  canyon: {
    road: paved([188, 146, 116], [166, 100, 62]),
    path: trodden([218, 174, 124]),
    stones: [180, 122, 84],
  },
  shoal: {
    road: paved([152, 136, 116], [142, 118, 92]),
    path: trodden([132, 108, 82]),
    stones: [134, 118, 96],
  },
  // 木棧地上不鋪石帶：磨白的木板痕跡加上散落的碎石砂土。
  dock: {
    road: meadow.road,
    path: [
      { fill: 'wear', tone: [158, 148, 134], opacity: .24, patch: .35, width: .52, feather: .32 },
      { fill: 'gravel', tone: [130, 117, 100], opacity: .95, patch: .7, width: .3, feather: .14 },
    ],
    stones: [116, 106, 90],
  },
}

const forward = [[1, 0], [0, 1], [1, 1], [-1, 1]] as const
const around = [...forward, ...forward.map(([x, y]) => [-x, -y] as const)]

const kindAt = (map: GameMap, tile: Tile): Kind | undefined => {
  const terrain = terrainAt(map, tile)
  return terrain === 'road' ? 'road' : terrain === 'rubble' ? 'path' : undefined
}

/** 同類格八向相連；小徑另外接上官道，官道不因旁邊的小徑變寬。 */
const linksOf = (map: GameMap, tile: Tile, kind: Kind) => around.map(([dx, dy]) => ({ x: tile.x + dx, y: tile.y + dy }))
  .filter(next => kindAt(map, next) === kind || (kind === 'path' && kindAt(map, next) === 'road'))

/** 哪些格子鋪官道或小徑、各自和哪些鄰格連起來。 */
export function planTrails(map: GameMap, tiles: LandscapeSection['ground']) {
  return tiles.flatMap(({ tile, id, city }) => {
    const kind = kindAt(map, tile)
    if (!kind || city || !trailLooks[id]) return []
    return [{ tile, id, kind, links: linksOf(map, tile, kind) }]
  })
}

type Trail = ReturnType<typeof planTrails>[number]

function noise(x: number, y: number, salt: number) {
  return ((Math.imul(x + 101 + salt, 73856093) ^ Math.imul(y + 57 - salt, 19349663)) >>> 7) % 1000 / 1000
}

const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c) }

/** 平滑的值噪聲，以世界座標取樣，各區塊畫出來才接得起來。 */
function grain(x: number, y: number, salt: number) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j)
  const top = noise(i, j, salt) * (1 - u) + noise(i + 1, j, salt) * u
  const bottom = noise(i, j + 1, salt) * (1 - u) + noise(i + 1, j + 1, salt) * u
  return top * (1 - v) + bottom * v
}

type Segment = readonly [ax: number, ay: number, bx: number, by: number, look: number]

/** 把格子中心往相連鄰格拉近一半，階梯狀的走向因此順成曲線；路的端點不動。 */
function nodeOf(map: GameMap, tile: Tile, kind: Kind): Tile {
  const links = linksOf(map, tile, kind)
  if (links.length < 2) return tile
  const sum = links.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }), { x: 0, y: 0 })
  return { x: (tile.x + sum.x / links.length) / 2, y: (tile.y + sum.y / links.length) / 2 }
}

/** 中線最遠影響到幾格外（最寬層的半寬、半個羽化寬度加上邊緣抖動）。 */
const reachOf = (kind: Kind) => Math.max(...Object.values(trailLooks).flatMap(look => look[kind].map(c => c.width + c.feather / 2))) + .3

const cellKey = (x: number, y: number) => x * 8192 + y

/** 依鄰近格分桶的中線線段，同一段只收一次。連線另一端的格子也收進來，區塊邊緣才看得到畫布外的路段。 */
function network(map: GameMap, trails: readonly Trail[], kind: Kind, looks: TrailLook[]) {
  const owners = new Map<number, readonly [Tile, string]>()
  const own = trails.filter(t => t.kind === kind)
  for (const { links, id } of own) for (const next of links) owners.set(cellKey(next.x, next.y), [next, id])
  for (const { tile, id } of own) owners.set(cellKey(tile.x, tile.y), [tile, id])
  const buckets = new Map<number, Segment[]>()
  const nodes = new Map<number, Tile>()
  const node = (tile: Tile) => {
    const key = cellKey(tile.x, tile.y)
    let at = nodes.get(key)
    if (!at) nodes.set(key, at = nodeOf(map, tile, kindAt(map, tile)!))
    return at
  }
  const done = new Set<string>()
  // 取樣點依所在格查桶：格內最遠點與中線扭動合計不到一格。
  const reach = reachOf(kind) + .75
  for (const [tile, id] of owners.values()) {
    // 小徑接進官道的那一端只有小徑這邊連過去。
    if (kindAt(map, tile) !== kind) continue
    const look = trailLooks[id]!
    if (!looks.includes(look)) looks.push(look)
    const links = linksOf(map, tile, kind)
    for (const next of links.length ? links : [tile]) {
      const from = cellKey(tile.x, tile.y), to = cellKey(next.x, next.y)
      const pair = from < to ? `${from}:${to}` : `${to}:${from}`
      if (done.has(pair)) continue
      done.add(pair)
      const a = node(tile), b = node(next)
      const segment: Segment = [a.x, a.y, b.x, b.y, looks.indexOf(look)]
      for (let x = Math.floor(Math.min(a.x, b.x) - reach); x <= Math.ceil(Math.max(a.x, b.x) + reach); x++) {
        for (let y = Math.floor(Math.min(a.y, b.y) - reach); y <= Math.ceil(Math.max(a.y, b.y) + reach); y++) {
          if (squared(x, y, segment) > reach * reach) continue
          const list = buckets.get(cellKey(x, y))
          if (list) list.push(segment)
          else buckets.set(cellKey(x, y), [segment])
        }
      }
    }
  }
  return buckets
}

/** 點到線段距離的平方。取樣迴圈裡每格要算很多次，不用解構。 */
function squared(x: number, y: number, segment: Segment) {
  const ax = segment[0], ay = segment[1], bx = segment[2], by = segment[3]
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0
  const u = x - ax - dx * t, v = y - ay - dy * t
  return u * u + v * v
}

/** 最近中線的距離（格）與它屬於哪個外觀。 */
function nearestOf(segments: readonly Segment[] | undefined, x: number, y: number) {
  let best = 81, look = 0
  if (segments) {
    for (let i = 0; i < segments.length; i++) {
      const far = squared(x, y, segments[i]!)
      if (far >= best) continue
      best = far
      look = segments[i]![4]
      // 已經在路心，再近一點畫出來也一樣。
      if (far < .04) break
    }
  }
  return { far: Math.sqrt(best), look }
}

/** 遮罩取樣間距、地景混色比例的取樣間距（世界像素），與一次合成的區塊邊長（取樣點數）。 */
const step = 4, mixStep = 64, block = 32
type Weights = Readonly<Record<string, number>>

type View = ReturnType<typeof viewOf>

/** 畫布涵蓋的世界像素範圍，四邊多一個取樣點供內插。 */
function viewOf(ctx: CanvasRenderingContext2D) {
  const { a, d, e, f } = ctx.getTransform()
  return { left: -e / a - step, top: -f / d - step, right: (ctx.canvas.width - e) / a + step, bottom: (ctx.canvas.height - f) / d + step }
}

/**
 * 一塊畫布上鋪得到路的取樣點：離兩種路中線各多遠（格）、邊緣抖動、磨損斑與各圖外觀的比重。
 * 中線先用低頻噪聲扭一下，走起來才不像用尺畫的。
 */
function survey(map: GameMap, trails: readonly Trail[], view: View, mix?: (at: Point) => Weights) {
  const centres = trails.map(t => project(t.tile))
  // 只算路面伸得到、又落在畫布上的部分。
  const left = Math.floor(Math.max(view.left, Math.min(...centres.map(p => p.x)) - TILE.width * 1.5) / step) * step
  const top = Math.floor(Math.max(view.top, Math.min(...centres.map(p => p.y)) - TILE.height * 3) / step) * step
  const width = Math.max(0, Math.ceil((Math.min(view.right, Math.max(...centres.map(p => p.x)) + TILE.width * 1.5) - left) / step))
  const height = Math.max(0, Math.ceil((Math.min(view.bottom, Math.max(...centres.map(p => p.y)) + TILE.height * 3) - top) / step))
  const looks: TrailLook[] = []
  const nets = { road: network(map, trails, 'road', looks), path: network(map, trails, 'path', looks) }
  const size = width * height
  const cells = new Int32Array(size), owner = new Uint8Array(size)
  const distance = { road: new Float32Array(size), path: new Float32Array(size) }
  const jitter = new Float32Array(size), patch = new Float32Array(size)
  const reach = { road: reachOf('road'), path: reachOf('path') }
  let count = 0
  for (let j = 0; j < height; j++) {
    const py = top + (j + .5) * step
    for (let i = 0; i < width; i++) {
      const px = left + (i + .5) * step
      const rawX = py / TILE.height + px / TILE.width, rawY = py / TILE.height - px / TILE.width
      const key = cellKey(Math.round(rawX), Math.round(rawY))
      const road = nets.road.get(key), path = nets.path.get(key)
      if (!road && !path) continue
      const x = rawX + (grain(px / 90, py / 60, 31) - .5) * .42, y = rawY + (grain(px / 90, py / 60, 37) - .5) * .42
      const byRoad = nearestOf(road, x, y), byPath = nearestOf(path, x, y)
      const toRoad = byRoad.far, toPath = byPath.far
      if (toRoad > reach.road && toPath > reach.path) continue
      cells[count] = j * width + i
      owner[count] = toRoad < toPath ? byRoad.look : byPath.look
      distance.road[count] = toRoad
      distance.path[count] = toPath
      jitter[count] = (grain(px / 30, py / 20, 41) - .5) * .34 + (grain(px / 9, py / 7, 43) - .5) * .2
      patch[count] = smooth((grain(px / 26, py / 17, 47) - .42) * 3.2)
      count++
    }
  }
  const field = { left, top, width, height, looks, cells: cells.subarray(0, count), distance, jitter, patch }
  return { ...field, weights: weigh(field, owner, mix) }
}

/** 每張圖外觀在各取樣點的比重。有 `mix` 時沿用地景原畫的交界混色比例，兩側路色才會漸變。 */
function weigh({ left, top, width, height, looks, cells }: { left: number; top: number; width: number; height: number; looks: TrailLook[]; cells: Int32Array },
  owner: Uint8Array, mix?: (at: Point) => Weights) {
  const originX = Math.floor(left / mixStep), originY = Math.floor(top / mixStep)
  const columns = Math.ceil(width * step / mixStep) + 2, rows = Math.ceil(height * step / mixStep) + 2
  const coarse: Float32Array[] = []
  // 混色比例變化很慢，隔一段取一次再內插。
  for (let i = 0; mix && i < columns * rows; i++) {
    const found = mix({ x: (originX + i % columns) * mixStep, y: (originY + Math.floor(i / columns)) * mixStep })
    for (const region in found) {
      const look = trailLooks[region === 'meadow' ? 'field' : region]
      if (!look || !found[region]) continue
      if (!looks.includes(look)) looks.push(look)
      const list = coarse[looks.indexOf(look)] ??= new Float32Array(columns * rows)
      list[i]! += found[region]!
    }
  }
  // 整塊畫布只碰得到一種外觀時，不必逐點混色。
  if (coarse.filter(Boolean).length < 2) return looks.map((_, look) => Float32Array.from({ length: cells.length }, (_, n) => owner[n] === look ? 1 : 0))
  const weights = looks.map(() => new Float32Array(cells.length))
  cells.forEach((cell, n) => {
    const u = (left + (cell % width + .5) * step) / mixStep - originX
    const v = (top + (Math.floor(cell / width) + .5) * step) / mixStep - originY
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, corner = j * columns + i
    let total = 0
    coarse.forEach((list, look) => {
      const value = list[corner]! * (1 - fx) * (1 - fy) + list[corner + 1]! * fx * (1 - fy)
        + list[corner + columns]! * (1 - fx) * fy + list[corner + columns + 1]! * fx * fy
      weights[look]![n] = value
      total += value
    })
    if (!total) weights[owner[n]!]![n] = 1
    else for (const list of weights) list[n]! /= total
  })
  return weights
}

/** 材質染成指定色調：保留原畫的明暗起伏與少量色差，平均色落在 `tone`。透明度不變。 */
export function retint(data: Uint8ClampedArray, [r, g, b]: Tone, contrast = 1.15) {
  const lum = (i: number) => data[i]! * .3 + data[i + 1]! * .55 + data[i + 2]! * .15
  let sum = 0, count = 0
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 127) { sum += lum(i); count++ }
  const mean = count ? sum / count : 1
  for (let i = 0; i < data.length; i += 4) {
    const own = lum(i), shade = 1 + (own / mean - 1) * contrast
    data[i] = r * shade + (data[i]! - own) * .3
    data[i + 1] = g * shade + (data[i + 1]! - own) * .3
    data[i + 2] = b * shade + (data[i + 2]! - own) * .3
  }
  return data
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

const tones = new WeakMap<HTMLImageElement, Map<string, ImageData>>()

/** 染色要逐像素算，每種色調只做一次。 */
function toned(source: HTMLImageElement, tone: Tone, contrast?: number) {
  const byTone = tones.get(source) ?? new Map<string, ImageData>()
  tones.set(source, byTone)
  let pixels = byTone.get(tone.join())
  if (pixels) return pixels
  const canvas = canvasOf(source.naturalWidth || source.width, source.naturalHeight || source.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0)
  pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  retint(pixels.data, tone, contrast)
  byTone.set(tone.join(), pixels)
  return pixels
}

/** 鋪面畫在和地面畫布相同的密度上；材質圖一個像素正好對一個畫布像素，不必重新取樣。 */
const density = 1.5
/** 一個遮罩取樣點在畫布上的邊長（像素）。 */
const dot = step * density
/** 一張材質在畫布上的邊長（像素）。 */
const period = 384
const materials: Readonly<Record<Exclude<Fill, 'wear'>, string>> = { paving: 'terrain/trail-paving', gravel: 'terrain/trail-gravel' }

type Survey = ReturnType<typeof survey>

/** 一層鋪面：每個取樣點的不透明度、碰得到的合成區塊，與貼在上面的材質（`wear` 是 1 × 1 的單色）。 */
interface Layer {
  readonly alpha: Float32Array
  readonly blocks: ReadonlySet<number>
  readonly data: ArrayLike<number>
  readonly size: number
}

/** 依離中線的距離算出不規則的羽化遮罩；同一層的幾種外觀按比重分掉覆蓋率。 */
function layersOf(field: Survey, kind: Kind, rank: number, image: (key: string) => HTMLImageElement) {
  const { width, height, cells, distance, jitter, patch } = field
  const columns = Math.ceil(width / block)
  const drawn = new Float32Array(cells.length)
  // 疊色的先後會改變交界的透明度，照 `trailLooks` 的順序疊，各區塊才一致。
  const order = Object.values(trailLooks)
  return [...field.looks.entries()].sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1])).flatMap(([which, look]): Layer[] => {
    const coat = look[kind][rank], weight = field.weights[which]!
    if (!coat) return []
    const alpha = new Float32Array(width * height)
    const blocks = new Set<number>()
    for (let n = 0; n < cells.length; n++) {
      const share = weight[n]!
      if (!share) continue
      drawn[n]! += share
      const cover = smooth((coat.width + jitter[n]! * 1.15 - distance[kind][n]!) / coat.feather + .5)
      if (!cover) continue
      const cell = cells[n]!, x = cell % width, y = (cell - x) / width
      alpha[cell] = cover * coat.opacity * (1 - coat.patch * patch[n]!) * share / drawn[n]!
      // 內插會把覆蓋率帶到相鄰取樣點，區塊邊上的要連隔壁一起畫。
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        blocks.add(Math.floor((y + dy) / block) * columns + Math.floor((x + dx) / block))
      }
    }
    if (!blocks.size) return []
    if (coat.fill === 'wear') return [{ alpha, blocks, data: [...coat.tone], size: 1 }]
    const material = toned(image(materials[coat.fill]), coat.tone)
    return [{ alpha, blocks, data: material.data, size: material.width }]
  })
}

/** 把一層疊進區塊像素（`x0`、`y0` 是區塊左上角的取樣點）。只走有覆蓋率的地方，成本跟著路面積走。 */
function blend(out: Uint8ClampedArray, field: Survey, { alpha, data, size }: Layer, x0: number, y0: number) {
  const { left, top, width, height } = field
  const side = block * dot
  // 區塊每一欄、每一列各自落在材質的哪個像素上，先算好。
  const wrap = (v: number) => (v % period + period) % period * size / period | 0
  const columns = new Int32Array(side), rows = new Int32Array(side)
  for (let n = 0; n < side; n++) {
    columns[n] = wrap((left + x0 * step) * density + n)
    rows[n] = wrap((top + y0 * step) * density + n) * size
  }
  const at = (i: number, j: number) => i < 0 || i >= width || j < 0 || j >= height ? 0 : alpha[j * width + i]!
  for (let j = y0 - 1; j < y0 + block; j++) {
    for (let i = x0 - 1; i < x0 + block; i++) {
      // 以四個取樣中心圍成的方格為單位做雙線性內插。
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1)
      if (!a && !b && !c && !d) continue
      const px = (i - x0) * dot + dot / 2, py = (j - y0) * dot + dot / 2
      for (let y = Math.max(0, py); y < Math.min(side, py + dot); y++) {
        const fy = (y - py + .5) / dot
        const from = a + (c - a) * fy, rise = (b + (d - b) * fy - from) / dot
        for (let x = Math.max(0, px); x < Math.min(side, px + dot); x++) {
          const over = from + rise * (x - px + .5)
          if (over <= 0) continue
          const index = (y * side + x) * 4, texel = size === 1 ? 0 : (rows[y]! + columns[x]!) * 4
          const below = out[index + 3]!
          if (!below) {
            out[index] = data[texel]!
            out[index + 1] = data[texel + 1]!
            out[index + 2] = data[texel + 2]!
            out[index + 3] = over * 255
            continue
          }
          const under = below / 255 * (1 - over), total = over + under
          const share = over / total
          out[index] = out[index]! + (data[texel]! - out[index]!) * share
          out[index + 1] = out[index + 1]! + (data[texel + 1]! - out[index + 1]!) * share
          out[index + 2] = out[index + 2]! + (data[texel + 2]! - out[index + 2]!) * share
          out[index + 3] = total * 255
        }
      }
    }
  }
}

let buffer: CanvasRenderingContext2D | undefined

/** 各層在記憶體裡疊好，每個區塊只上傳、貼圖一次；多張暫存畫布來回合成在區塊建立時太慢。 */
function compose(ctx: CanvasRenderingContext2D, field: Survey, layers: readonly Layer[]) {
  const side = block * dot, columns = Math.ceil(field.width / block)
  buffer ??= canvasOf(side, side).getContext('2d')!
  for (const key of new Set(layers.flatMap(layer => [...layer.blocks]))) {
    const x = (key % columns + columns) % columns, y = (key - x) / columns
    const pixels = buffer.createImageData(side, side)
    for (const layer of layers) if (layer.blocks.has(key)) blend(pixels.data, field, layer, x * block, y * block)
    buffer.putImageData(pixels, 0, 0)
    ctx.drawImage(buffer.canvas, field.left + x * block * step, field.top + y * block * step, block * step, block * step)
  }
}

const stones = 'terrain/trail-stones'
/** 石塊圖集一格 64 × 48：上排扁石板，下排小礫石。 */
const stoneCell = { width: 64, height: 48, columns: 4 }

const sheets = new WeakMap<ImageData, HTMLCanvasElement>()

/** 染色後的石塊圖集。石塊原畫本身明暗就強，染色時不再拉開。 */
function stoneSheet(source: HTMLImageElement, tone: Tone) {
  const pixels = toned(source, tone, .8)
  let canvas = sheets.get(pixels)
  if (!canvas) {
    sheets.set(pixels, canvas = canvasOf(pixels.width, pixels.height))
    canvas.getContext('2d')!.putImageData(pixels, 0, 0)
  }
  return canvas
}

/** 路邊零星散落的石塊，壓在鋪面與草土的交界上。 */
function paintStones(ctx: CanvasRenderingContext2D, map: GameMap, trails: readonly Trail[], image: (key: string) => HTMLImageElement) {
  for (const { tile, id, kind } of trails) {
    const out = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      .filter(([dx, dy]) => !kindAt(map, { x: tile.x + dx, y: tile.y + dy }))
    if (!out.length) continue
    const node = nodeOf(map, tile, kind)
    for (let i = 0; i < 2; i++) {
      if (noise(tile.x, tile.y, 11 + i) > (kind === 'road' ? .2 : .11)) continue
      const [dx, dy] = out[Math.floor(noise(tile.x, tile.y, 13 + i) * out.length)]!
      const reach = trailLooks[id]![kind].at(-1)!.width + (noise(tile.x, tile.y, 15 + i) - .55) * .55
      const along = (noise(tile.x, tile.y, 17 + i) - .5) * .9
      const at = project({ x: node.x + dx * reach + dy * along, y: node.y + dy * reach + dx * along })
      const slab = kind === 'road' && noise(tile.x, tile.y, 19 + i) < .4
      const frame = Math.floor(noise(tile.x, tile.y, 21 + i) * stoneCell.columns)
      const size = (slab ? .5 : .28) + noise(tile.x, tile.y, 23 + i) * .36
      const w = stoneCell.width * size, h = stoneCell.height * size
      const sheet = stoneSheet(image(stones), trailLooks[id]!.stones)
      // 備援圖長寬各半，格子依圖寬換算。
      const scale = sheet.width / (stoneCell.width * stoneCell.columns)
      ctx.drawImage(sheet, frame * stoneCell.width * scale, (slab ? 0 : stoneCell.height) * scale,
        stoneCell.width * scale, stoneCell.height * scale, at.x - w / 2, at.y - h / 2, w, h)
    }
  }
}

/** 載入時先把各外觀的色調染好；留到第一次鋪到才染，那一塊的建立會多花幾十毫秒。 */
export function warmTrails(image: (key: string) => HTMLImageElement) {
  if (typeof document === 'undefined') return
  for (const look of Object.values(trailLooks)) {
    for (const coat of [...look.road, ...look.path]) if (coat.fill !== 'wear') toned(image(materials[coat.fill]), coat.tone)
    stoneSheet(image(stones), look.stones)
  }
}

/** 只在地面建立時烘焙：先鋪各層路面，再撒路邊石塊。官道蓋在小徑上。 */
export function paintTrails(ctx: CanvasRenderingContext2D, map: GameMap, tiles: LandscapeSection['ground'],
  image: (key: string) => HTMLImageElement, mix?: (at: Point) => Weights) {
  const trails = planTrails(map, tiles)
  if (!trails.length || typeof document === 'undefined' || typeof ImageData === 'undefined') return
  const field = survey(map, trails, viewOf(ctx), mix)
  // 小徑鋪在官道的夯土墊層之上、鋪石之下。
  compose(ctx, field, ([['road', 0], ['path', 0], ['path', 1], ['road', 1]] as const)
    .flatMap(([kind, rank]) => trails.some(t => t.kind === kind) ? layersOf(field, kind, rank, image) : []))
  paintStones(ctx, map, trails, image)
}
