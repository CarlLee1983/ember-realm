import type { GameMap, Point, Tile } from '../core/map'
import { project } from './iso'
import type { LandscapeSection } from './landscape-layout'

type Pond = { id: string; rings: Point[][] }
const ponds = new WeakMap<GameMap['terrain'], Map<number, Pond>>()
const directions = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]

function grain(x: number, y: number) {
  const n = Math.sin(x * 41.538 + y * 29.71) * 43758.5453
  return n - Math.floor(n)
}

// 以每段岸的中點作二次樣條控制點。長彎在格距內變化，近看另有不規則的沖刷缺口。
function shoreline(centers: Point[]) {
  const points = []
  const n = centers.length
  for (const [i, b] of centers.entries()) {
    const a = centers[(i + n - 1) % n], c = centers[(i + 1) % n]
    for (let j = 0; j < 12; j++) {
      const t = j / 12, u = .5 * (1 - t) ** 2, v = .5 * t ** 2
      const x = b.x + u * (a.x - b.x) + v * (c.x - b.x)
      const y = b.y + u * (a.y - b.y) + v * (c.y - b.y)
      points.push({
        x: x + Math.sin(x * .23 + y * .12) * 1.3 + 2.8 * (grain(x, y) - .5),
        y: y + Math.sin(x * .17 - y * .25) * .7 + 1.6 * (grain(y, x) - .5),
      })
    }
  }
  return points
}

export const coastMaps = new Set(['port', 'shoal', 'dock', 'sluice', 'tower', 'tower-top'])

/** 塔內的封閉光井保留下陷岩層；最外圈的深坑仍不可走，但可俯瞰海面。 */
export function aboveSea(id: string, { x, y }: Tile) {
  if (id === 'tower') return x < 8 || x > 55 || y < 8 || y > 55
  if (id === 'tower-top') return x < 7 || x > 32 || y < 8 || y > 29 ? (x < 7 || x > 32 || y > 31) : false
  return false
}

function tracePond(map: GameMap, start: Tile, pond: Pond, index: Map<number, Pond>) {
  const coastal = coastMaps.has(pond.id)
  const key = (x: number, y: number) => y * (map.width + 2) + x
  const wet = (x: number, y: number) => {
    const terrain = map.terrain[y]?.[x]
    if (terrain) return terrain === 'water' || terrain === 'pit' && aboveSea(pond.id, { x, y })
    return coastal && x >= -1 && y >= -1 && x <= map.width && y <= map.height
  }
  const queue = [start]
  index.set(key(start.x, start.y), pond)
  for (const { x, y } of queue) {
    for (const d of directions) {
      const i = x + d.x, j = y + d.y
      if (wet(i, j) && !index.has(key(i, j))) {
        index.set(key(i, j), pond)
        queue.push({ x: i, y: j })
      }
    }
  }

  // 固定起邊與巡岸方向，區塊載入順序不影響島嶼及最外圈的取樣。
  queue.sort((a, b) => a.y - b.y || a.x - b.x)
  const seen = new Set<number>()
  for (const tile of queue) {
    for (let side = 0; side < 4; side++) {
      let { x, y } = tile, s = side
      const edge = () => key(x, y) * 4 + s
      if (wet(x + directions[s].x, y + directions[s].y) || seen.has(edge())) continue
      const ring = []
      do {
        seen.add(edge())
        const out = directions[s], ahead = directions[(s + 1) % 4]
        // 方形小塘側面向外彎，兩端收窄。長岸則交錯侵蝕，仍不越過相鄰的陸地格心。
        const across = (n: number) => wet(x + ahead.x * n, y + ahead.y * n)
        const noise = grain(x + s * 7, y)
        const pier = pond.id === 'ferry' && map.terrain[y + out.y]?.[x + out.x] === 'road'
        const radius = pier ? .72 : !across(1) || !across(-1) ? .37 + noise * .13
          : !across(2) && !across(-2) ? .64 + noise * .15 : .35 + noise * .39
        ring.push(project({ x: x + radius * out.x, y: y + radius * out.y }))
        // 水在右側。前方無水先右轉，避免斜對角的水格被誤接。
        if (!wet(x + ahead.x, y + ahead.y)) s = (s + 1) % 4
        else {
          x += ahead.x
          y += ahead.y
          if (wet(x + out.x, y + out.y)) {
            x += out.x
            y += out.y
            s = (s + 3) % 4
          }
        }
      } while (!seen.has(edge()))
      pond.rings.push(shoreline(ring))
    }
  }
}

/** 依實體水格找到整片水域。每區塊只重繪與光暈相交的池塘。 */
export function planWatercourses(map: GameMap, tiles: LandscapeSection['ground']) {
  let index = ponds.get(map.terrain)
  if (!index) ponds.set(map.terrain, index = new Map())
  const visible = new Set<Pond>()
  // 用一圈虛擬水格串起地圖邊界，僅把最外環推至畫布之外，保留完整島岸。
  // 連續戶外一塊畫布可能跨海岸與陸地，只要碰到海岸就補外海，免得相鄰畫布有的有海、有的沒有。
  const id = tiles.find(tile => coastMaps.has(tile.id))?.id
  if (id) {
    const start = -(map.width + 2) - 1
    let sea = index.get(start)
    if (!sea) {
      sea = { id, rings: [] }
      tracePond(map, { x: -1, y: -1 }, sea, index)
      const r = (map.width + map.height) * 64
      sea.rings[0] = [{ x: -r, y: -r }, { x: r, y: -r }, { x: r, y: r }, { x: -r, y: r }]
    }
    visible.add(sea)
  }
  for (const { id, tile, terrain } of tiles) {
    // 實體圖以外的海格由上面的外海帶過。
    if (terrain !== 'water' || map.terrain[tile.y]?.[tile.x] === undefined) continue
    let pond = index.get(tile.y * (map.width + 2) + tile.x)
    if (!pond) {
      pond = { id, rings: [] }
      tracePond(map, tile, pond, index)
    }
    visible.add(pond)
  }
  return [...visible].sort((a, b) => a.rings[0][0].y - b.rings[0][0].y)
}

type Brush = CanvasRenderingContext2D

function texture(ctx: Brush, source: HTMLImageElement, width: number, height: number) {
  const pattern = ctx.createPattern(source, 'repeat')!
  pattern.setTransform({ a: width / source.width, d: height / source.height })
  return pattern
}

const contours = new WeakMap<Pond, { pool: Path2D; crest: Path2D }>()

function banks(pond: Pond) {
  const cached = contours.get(pond)
  if (cached) return cached
  const { rings, id } = pond
  const pool = new Path2D(), crest = new Path2D()
  const height = id === 'highlands' ? 10 : id === 'marsh' || id === 'ferry' ? 4 : 7
  for (const ring of rings) {
    for (const [i, { x, y }] of ring.entries()) {
      const rise = height * (.7 + .24 * Math.sin(.06 * x + .05 * y) + .2 * grain(y, x))
      const lip = x + Math.sin(y * .22) * 2
      if (i) {
        pool.lineTo(x, y)
        crest.lineTo(lip, y - rise)
      } else {
        pool.moveTo(x, y)
        crest.moveTo(lip, y - rise)
      }
    }
    pool.closePath()
    crest.closePath()
  }
  const paths = { pool, crest }
  contours.set(pond, paths)
  return paths
}

// 共用一枚軟邊河床筆刷，不存取畫布像素，也不為各分區另存水面圖。
const beds = new WeakMap<HTMLImageElement, HTMLCanvasElement>()

function riverbed(source: HTMLImageElement) {
  const cached = beds.get(source)
  if (cached) return cached
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 160
  const ctx = stamp.getContext('2d')!
  ctx.drawImage(source, 32, 32, source.width * .45, source.height * .45, 0, 0, 160, 160)
  const mask = ctx.createRadialGradient(80, 80, 0, 80, 80, 80)
  mask.addColorStop(0, '#fff')
  mask.addColorStop(.45, '#ffffffba')
  mask.addColorStop(1, '#ffffff00')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, 160, 160)
  beds.set(source, stamp)
  return stamp
}

// 地面畫布只會縮放與平移。大湖跨越多張畫布，保留完整水線，但只畫會碰到當前畫布的筆觸。
function brushBounds(ctx: Brush) {
  const { a, d, e, f } = ctx.getTransform()
  const x0 = -e / a - 64, x1 = (ctx.canvas.width - e) / a + 64
  const y0 = -f / d - 64, y1 = (ctx.canvas.height - f) / d + 64
  return (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1
}

type Near = ReturnType<typeof brushBounds>

function shallows(ctx: Brush, { id, rings }: Pond, bed: HTMLCanvasElement, near: Near) {
  const hue = id === 'marsh' ? '#b4ad64' : id === 'highlands' ? '#74c9dc' : '#78cfae'
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 7) {
      const { x, y } = ring[i]
      if (!near(x, y)) continue
      const seed = grain(x, y)
      const sun = id !== 'ferry' && Math.sin(x * .053 + y * .026) + seed > .21
      const width = 21 + 36 * grain(y, x), height = width * (.33 + .36 * seed)
      ctx.save()
      ctx.translate(x, y + (sun ? 0 : 3))
      ctx.scale(seed < .5 ? -width : width, height)
      if (sun) {
        ctx.globalAlpha = .28 + .22 * seed
        ctx.drawImage(bed, -1, -1, 2, 2)
        ctx.globalAlpha = 1
      }
      const color = sun ? hue : '#031718'
      const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      haze.addColorStop(0, color + (sun ? '68' : '80'))
      haze.addColorStop(1, color + '00')
      ctx.fillStyle = haze
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
  }
}

function shorePlants(ctx: Brush, pond: Pond, pool: Path2D, atlas: HTMLImageElement, near: Near) {
  const { id, rings } = pond
  if (id === 'ferry' || coastMaps.has(id)) return
  const accents = []
  for (const ring of rings) {
    for (let i = 2; i < ring.length;) {
      const { x, y } = ring[i]
      const seed = grain(x, y)
      i += 12 + Math.floor(seed * seed * 62)
      if (!near(x, y)) continue
      const choice = grain(y, x)
      const stone = choice < (id === 'highlands' ? .72 : .34)
      const cell = stone ? (grain(x, x) < .54 ? 4 : 1) : (choice < .79 ? 0 : 3)
      const width = (stone ? 20 : 28) + 29 * grain(y, y)
      accents.push({ x, y, cell, width })
      if (seed > .66) {
        accents.push({ x: x - width * .35, y: y + 1, cell: stone ? 0 : 1, width: width * .62 })
      }
      if (id === 'highlands' || seed < .62 || choice < .45) continue
      const { x: ax, y: ay } = ring[(i - 6) % ring.length]
      const length = Math.hypot(ax - x, ay - y) || 1
      accents.push({ x: x - (ay - y) * 21 / length, y: y + (ax - x) * 21 / length,
        cell: seed > .82 ? 2 : 5, width: 20 + seed * 14 })
    }
  }
  if (!accents.length) return
  const w = atlas.width / 3, h = atlas.height / 2
  accents.sort((a, b) => a.y - b.y)
  // 第一次只在水面內畫浮葉與倒影，第二次從遠到近畫岸邊岩草。
  for (const wet of [true, false]) {
    ctx.save()
    if (wet) ctx.clip(pool)
    for (const { x, y, cell, width } of accents) {
      const lily = cell % 3 === 2
      if (!wet && lily) continue
      const height = width * (lily ? .54 : .75)
      const left = (cell % 3) * w, top = Math.floor(cell / 3) * h
      const reflection = wet && !lily
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(grain(x + 7, y) < .5 ? -1 : 1, reflection ? -.53 : 1)
      if (reflection) ctx.globalAlpha = .23
      else {
        ctx.shadowColor = '#11190fc4'
        ctx.shadowBlur = lily ? 2 : 5
        ctx.shadowOffsetX = 1
        ctx.shadowOffsetY = 2
      }
      ctx.drawImage(atlas, left, top, w, h, -width * .5, -height * (lily ? .52 : .87), width, height)
      ctx.restore()
    }
    ctx.restore()
  }
}

/** 水面、岸壁和倒影都在地面烘焙時畫一次，共用實體世界的紋理原點。 */
export function paintWatercourses(ctx: Brush, map: GameMap, tiles: LandscapeSection['ground'],
  image: (key: string) => HTMLImageElement) {
  const visible = planWatercourses(map, tiles)
  if (!visible.length) return
  const near = brushBounds(ctx)
  const water = texture(ctx, image('terrain/spring-water'), 660, 248)
  const stone = texture(ctx, image('terrain/strata'), 192, 98)
  const bed = riverbed(image('terrain/riverbed'))
  const atlas = image('props/bank-flora')
  ctx.save()
  ctx.lineJoin = 'round'
  for (const pond of visible) {
    const { id } = pond
    const { pool, crest } = banks(pond)
    const tint = id === 'marsh' ? '#66702d7d' : id === 'highlands' ? '#12639973'
      : id === 'tower' || id === 'tower-top' ? '#0b284688'
      : id === 'dock' ? '#2f4259a0' : id === 'sluice' ? '#092e42ac'
      : id === 'port' ? '#143b62a1' : id === 'shoal' ? '#19879680'
      : id === 'ferry' ? '#516e876a' : '#0e867442'
    // 灘地逐漸混入地面，抬高的後岸露出岩層。前岸則由水面蓋住岩臉。
    ctx.save()
    for (const ring of pond.rings) {
      for (let i = 0; i < ring.length; i += 9) {
        const { x, y } = ring[i]
        if (!near(x, y)) continue
        const size = 14 + 17 * grain(x, y)
        ctx.globalAlpha = .42 + .43 * grain(y, x)
        ctx.drawImage(bed, x - size, y - size * .66, size * 2, size * 1.22)
      }
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = stone
    ctx.fill(crest)
    ctx.lineWidth = .75
    ctx.strokeStyle = '#edd9966b'
    ctx.stroke(crest)
    ctx.restore()

    ctx.fillStyle = water
    ctx.fill(pool)
    ctx.fillStyle = tint
    ctx.fill(pool)
    ctx.save()
    ctx.clip(pool)
    shallows(ctx, pond, bed, near)
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#181e1763'
    ctx.stroke(pool)
    ctx.restore()

    shorePlants(ctx, pond, pool, atlas, near)
  }
  ctx.restore()
}
