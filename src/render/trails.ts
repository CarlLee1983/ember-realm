import { terrainAt, type GameMap, type Tile } from '../core/map'
import { terrainArt } from '../data/art'
import { variantFor } from './art'
import type { LandscapeSection } from './landscape-layout'
import { project, TILE } from './iso'

type Kind = 'road' | 'path'
type Wash = readonly [mode: GlobalCompositeOperation, color: string]
interface Surface { readonly washes: readonly Wash[]; readonly edge: readonly [light: string, dark: string] }
interface TrailLook { readonly shoulder: string; readonly road: Surface; readonly path: Surface }

const grey = (alpha: number): Wash => ['saturation', `rgba(128, 128, 128, ${alpha})`]

// 各地貌的鋪面要和底色拉開明暗：深底鋪淺石、淺底鋪深石。
const meadow: TrailLook = {
  shoulder: '48, 32, 16',
  road: { washes: [grey(.3), ['screen', 'rgba(130, 124, 104, 0.26)']], edge: ['#b7ab8c', '#544630'] },
  path: { washes: [['screen', 'rgba(116, 100, 68, 0.2)']], edge: ['#bba57a', '#55442a'] },
}
const rust: TrailLook = {
  shoulder: '30, 16, 10',
  road: { washes: [grey(.7), ['screen', 'rgba(128, 130, 122, 0.32)']], edge: ['#bdb4a2', '#4b3a2c'] },
  path: { washes: [grey(.45), ['screen', 'rgba(150, 132, 100, 0.34)']], edge: ['#c9b592', '#52392a'] },
}

/** 有官道或小徑的戶外野外圖；據點街道與室內樓層照舊用地磚疊印。 */
export const trailLooks: Readonly<Record<string, TrailLook>> = {
  field: meadow,
  highlands: {
    shoulder: '62, 40, 14',
    road: meadow.road,
    path: { washes: [grey(.25), ['multiply', 'rgba(156, 122, 96, 0.82)']], edge: ['#a58c66', '#4a3418'] },
  },
  marsh: {
    shoulder: '18, 20, 12',
    road: meadow.road,
    path: { washes: [grey(.4), ['screen', 'rgba(128, 136, 112, 0.3)']], edge: ['#b3b396', '#3b3a28'] },
  },
  wastes: rust,
  'wastes-west': rust,
  canyon: {
    shoulder: '52, 20, 10',
    road: rust.road,
    path: { washes: [grey(.75), ['screen', 'rgba(132, 128, 134, 0.36)']], edge: ['#d2c5b4', '#5e3422'] },
  },
  shoal: {
    shoulder: '92, 72, 50',
    // 和西岸的官道同一條路、同色系，只少提亮一點，在鹽地上看得出來。
    road: { washes: [grey(.7), ['screen', 'rgba(128, 130, 122, 0.08)']], edge: ['#aaa290', '#4c3e2e'] },
    path: { washes: [['multiply', 'rgba(188, 164, 130, 0.85)']], edge: ['#9e8a68', '#5c4a32'] },
  },
  dock: {
    shoulder: '22, 14, 8',
    road: meadow.road,
    path: { washes: [grey(.8), ['screen', 'rgba(116, 130, 136, 0.34)']], edge: ['#c3c4ba', '#2e2a24'] },
  },
}

const forward = [[1, 0], [0, 1], [1, 1], [-1, 1]] as const
const around = [...forward, ...forward.map(([x, y]) => [-x, -y] as const)]

/** 哪些格子鋪官道或小徑、各自和哪些鄰格連起來。同類格八向相連；小徑另外接上官道，官道不因旁邊的小徑變寬。 */
export function planTrails(map: GameMap, tiles: LandscapeSection['ground']) {
  const kindAt = (tile: Tile): Kind | undefined => {
    const terrain = terrainAt(map, tile)
    return terrain === 'road' ? 'road' : terrain === 'rubble' ? 'path' : undefined
  }
  return tiles.flatMap(({ tile, id, local, city }) => {
    const kind = kindAt(tile)
    if (!kind || city || !trailLooks[id]) return []
    const links = around.map(([dx, dy]) => ({ x: tile.x + dx, y: tile.y + dy }))
      .filter(next => kindAt(next) === kind || (kind === 'path' && kindAt(next) === 'road'))
    return [{ tile, id, local, kind, links }]
  })
}

type Trail = ReturnType<typeof planTrails>[number]
type Disc = Tile & { r: number }

function noise(x: number, y: number, salt: number) {
  return ((Math.imul(x + 101 + salt, 73856093) ^ Math.imul(y + 57 - salt, 19349663)) >>> 7) % 1000 / 1000
}

/** 官道兩格寬、小徑不到一格；圓心與半徑依世界格抖動，邊緣不會是一條直線。 */
function disc({ x, y }: Tile, kind: Kind): Disc {
  const road = kind === 'road'
  return {
    x: x + (noise(x, y, 1) - .5) * (road ? .18 : .3),
    y: y + (noise(x, y, 2) - .5) * (road ? .18 : .3),
    r: (road ? .56 : .3) + noise(x, y, 3) * (road ? .16 : .14),
  }
}

/** 兩個圓的凸包；孤立格就是一個圓。所有輪廓同向，重疊處以 nonzero 併成一片。 */
function capsule(target: Path2D, discs: readonly Disc[], grow: number) {
  const points = discs.flatMap(d => Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6
    return project({ x: d.x + Math.cos(a) * (d.r + grow), y: d.y + Math.sin(a) * (d.r + grow) })
  })).sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (list: typeof points) => {
    const hull: typeof points = []
    for (const p of list) {
      while (hull.length > 1) {
        const a = hull[hull.length - 2]!, b = hull[hull.length - 1]!
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break
        hull.pop()
      }
      hull.push(p)
    }
    return hull.slice(0, -1)
  }
  const outline = [...half(points), ...half([...points].reverse())]
  outline.forEach((p, i) => i ? target.lineTo(p.x, p.y) : target.moveTo(p.x, p.y))
  target.closePath()
}

const tints = new WeakMap<HTMLImageElement, Map<Surface, HTMLCanvasElement>>()

/** 地磚依地貌調色後另存一張；調色混合很貴，不能每個區塊整片重做。 */
function tinted(source: HTMLImageElement, surface: Surface) {
  const bySurface = tints.get(source) ?? new Map<Surface, HTMLCanvasElement>()
  tints.set(source, bySurface)
  let canvas = bySurface.get(surface)
  if (canvas) return canvas
  canvas = document.createElement('canvas')
  canvas.width = source.naturalWidth || source.width
  canvas.height = source.naturalHeight || source.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(source, 0, 0)
  for (const [mode, color] of surface.washes) {
    ctx.globalCompositeOperation = mode
    ctx.fillStyle = color
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(source, 0, 0)
  bySurface.set(surface, canvas)
  return canvas
}

/** 官道用石板地磚、小徑用碎石地磚，照地格鋪（和據點街道同一套拼法），鏡射裁切會出現萬花筒紋。 */
function lay(ctx: CanvasRenderingContext2D, trails: readonly Trail[], surface: Surface, image: (key: string) => HTMLImageElement) {
  const seen = new Set<string>()
  for (const { tile, kind, local } of trails) {
    for (const [dx, dy] of [[0, 0] as const, ...around]) {
      const next = { x: tile.x + dx, y: tile.y + dy }
      if (seen.has(`${next.x},${next.y}`)) continue
      seen.add(`${next.x},${next.y}`)
      const at = project(next)
      const key = variantFor(terrainArt[kind === 'road' ? 'stone' : 'rubble'], { x: local.x + dx, y: local.y + dy })
      ctx.drawImage(tinted(image(key), surface), at.x - TILE.width / 2 - 1, at.y - TILE.height / 2 - .5, TILE.width + 2, TILE.height + 1)
    }
  }
}

/** 邊緣再咬上幾塊小圓，長直路段不會是一條直線。 */
function bumps(tile: Tile, own: Disc): Disc[] {
  return [0, 1].map(i => {
    const a = noise(tile.x, tile.y, 5 + i) * Math.PI * 2, r = .14 + noise(tile.x, tile.y, 7 + i) * .14
    return { x: own.x + Math.cos(a) * (own.r - .06), y: own.y + Math.sin(a) * (own.r - .06), r }
  })
}

/** 小徑鋪面上的散石。 */
function paintGravel(ctx: CanvasRenderingContext2D, trails: readonly Trail[], [light, dark]: Surface['edge']) {
  for (const { tile, kind } of trails) {
    const own = disc(tile, kind)
    for (let i = 0; i < 9; i++) {
      const a = noise(tile.x + i * 7, tile.y, 17) * Math.PI * 2, d = noise(tile.x, tile.y + i * 7, 19) * (own.r - .08)
      const at = project({ x: own.x + Math.cos(a) * d, y: own.y + Math.sin(a) * d })
      const size = 1 + noise(tile.x - i, tile.y + i, 23) * 2.1
      ctx.fillStyle = dark
      ctx.fillRect(at.x - size, at.y, size * 2, size * .8)
      ctx.fillStyle = light
      ctx.fillRect(at.x - size, at.y - size * .45, size * 1.6, size * .7)
    }
  }
}

/** 只在地面建立時烘焙：路肩土色、地磚紋理、依地貌調色，官道再砌路緣石、小徑撒碎石。 */
export function paintTrails(ctx: CanvasRenderingContext2D, map: GameMap, tiles: LandscapeSection['ground'],
  image: (key: string) => HTMLImageElement) {
  const trails = planTrails(map, tiles)
  if (!trails.length || typeof document === 'undefined' || typeof Path2D === 'undefined') return
  for (const kind of ['path', 'road'] as const) {
    // 共用外觀的地圖併成一片；路肩全部畫完才鋪面，交界處不會有另一側的路肩壓在路面上。
    const groups = [...new Set(trails.filter(t => t.kind === kind).map(t => trailLooks[t.id]!))].map(look => {
      const list = trails.filter(t => t.kind === kind && trailLooks[t.id] === look)
      const shapes = list.flatMap(t => {
        const own = disc(t.tile, kind)
        // 兩頭都鋪同一種的連線只畫一次；小徑接官道是單向的。
        const links = t.links.filter(next => next.y > t.tile.y || (next.y === t.tile.y && next.x > t.tile.x)
          || (kind === 'path' && terrainAt(map, next) === 'road'))
        return [[own], ...bumps(t.tile, own).map(bump => [bump]), ...links.map(next => [own, disc(next, kind)])]
      })
      const union = (grow: number) => {
        const path = new Path2D()
        for (const shape of shapes) capsule(path, shape, grow)
        return path
      }
      return { look, list, union }
    })
    ctx.save()
    for (const { look, union } of groups) {
      for (const [grow, alpha] of [[.3, .2], [.13, .34]] as const) {
        ctx.fillStyle = `rgba(${look.shoulder}, ${alpha})`
        ctx.fill(union(grow))
      }
    }
    for (const { look, list, union } of groups) {
      const surface = union(0)
      ctx.save()
      ctx.clip(surface)
      lay(ctx, list, look[kind], image)
      ctx.restore()
      if (kind === 'road') paintEdge(ctx, list, look[kind].edge)
      else paintGravel(ctx, list, look[kind].edge)
    }
    ctx.restore()
  }
}

/** 官道的路緣石只落在整條路的外緣：落在任何鄰格路面裡的就不畫。 */
function paintEdge(ctx: CanvasRenderingContext2D, trails: readonly Trail[], [light, dark]: Surface['edge']) {
  for (const { tile, kind, links } of trails) {
    const own = disc(tile, kind)
    const near = [own, ...links.map(next => disc(next, kind))]
    for (let i = 0; i < 10; i++) {
      const seed = noise(tile.x * 3 + i, tile.y * 5 - i, 11)
      const a = (i + seed) * Math.PI / 5
      const reach = own.r + (seed - .5) * .16
      const x = own.x + Math.cos(a) * reach, y = own.y + Math.sin(a) * reach
      const buried = near.slice(1).some(other => {
        const dx = other.x - own.x, dy = other.y - own.y
        const t = Math.max(0, Math.min(1, ((x - own.x) * dx + (y - own.y) * dy) / (dx * dx + dy * dy)))
        return Math.hypot(x - own.x - dx * t, y - own.y - dy * t) < own.r + (other.r - own.r) * t - .12
      })
      if (buried) continue
      const at = project({ x, y })
      const size = 3 + seed * 2.6
      ctx.fillStyle = dark
      ctx.beginPath()
      ctx.ellipse(at.x, at.y + 1.2, size, size * .55, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = light
      ctx.beginPath()
      ctx.ellipse(at.x - .4, at.y, size * .86, size * .42, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
