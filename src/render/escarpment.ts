import { inRect, terrainAt, type GameMap, type Point } from '../core/map'
import type { LandscapeSection } from './landscape-layout'
import { project } from './iso'

type Ground = LandscapeSection['ground']
type Regions = LandscapeSection['regions']
type Rim = Point & { rise: number }
type Face = { a: Rim; b: Rim; lit: boolean; edge: Rim[] }

/** 斷面和其上的草皮共用侵蝕後的輪廓，在岩脈轉折處留下突出的岩鼻和低凹裂隙。 */
function fracture(a: Rim, b: Rim, lit: boolean): Face {
  const edge = [a]
  const bulge = 4 * Math.sin(a.x * .17 - b.y * .31)
  for (let i = 1; i < 8; i++) {
    const t = i / 8, x = a.x + (b.x - a.x) * t
    const chip = Math.sin(x * .6 + a.y) * 1.2 + Math.cos(x * .23) * 1.7
    const curve = bulge * Math.sin(t * Math.PI)
    const y = a.y + (b.y - a.y) * t + curve + chip * .65
    const rise = Math.max(2, a.rise + (b.rise - a.rise) * t + 1 - chip + 2 * Math.cos(x * .39))
    edge.push({ x, y, rise })
  }
  edge.push(b)
  return { a, b, lit, edge }
}

/** 相鄰的格子各自從同一個世界格角取樣。即使另一格不在本區塊的取景範圍，交界也不會露出內牆。 */
export function planEscarpments(map: GameMap, tiles: Ground, regions?: Regions, upper = false) {
  function support(x: number, y: number) {
    const tile = { x, y }
    return terrainAt(map, tile) === 'cliff' && (!regions || regions.some(r => inRect(r, tile)))
  }

  function slab(x: number, y: number) {
    return support(x, y) && support(x + 1, y) && support(x, y + 1) && support(x + 1, y + 1)
  }

  // 第二層以 2×2 山體的中心為格心，向內退半格。
  function rock(x: number, y: number) {
    if (!upper) return support(x, y)
    if (!slab(x, y)) return false
    // 狹長的山脊只留尖峰，山體較厚時容許連續台地；谷口不疊出第二圈圍牆。
    const thick = (slab(x - 1, y) || slab(x + 1, y)) && (slab(x, y - 1) || slab(x, y + 1))
    const spine = Math.sin(x * 1.4 + y * .53) + Math.cos(x * .41 - y * 1.26)
    return spine > (thick ? -.45 : 1.49)
  }

  const corners = new Map<number, Rim>()
  function corner(x: number, y: number): Rim {
    const key = y * (map.width + 1) + x
    const cached = corners.get(key)
    if (cached) return cached
    const p = project({ x: x - .5, y: y - .5 })
    const back = +rock(x - 1, y - 1), front = +rock(x, y)
    const left = +rock(x - 1, y), right = +rock(x, y - 1)
    const count = back + front + left + right
    const curve = count === 1 ? 13 : count === 3 ? -6 : 0
    const fold = Math.sin(x * .75 + y * .54) + Math.cos(y * 1.2 - x * .38)
    // 後方是低地時保留格心到崖背的距離，山體內部才可繼續拔高。
    const rise = back ? Math.min(30, 16 + 4 * (left + right) + fold * 6) : 6 + curve * front / 2 + fold * .6
    const split = Math.cos(x * 2.3 - y * 1.8) + Math.sin(x * 2.8 + y * 1.7)
    const offset = curve * (right - left) + fold * 2.2 + split * (upper ? 5 : 3.5)
    const rim = {
      x: p.x + Math.max(-13, Math.min(13, offset)),
      y: p.y - (upper ? 1 + fold * 2.7 : 0) + curve * (front - back) / 2 + Math.sin(x * 2 - y) * 2,
      rise: back && front && left !== right ? 9
        : upper ? (back ? rise * (.47 + .16 * split) : rise * .41) : rise,
    }
    corners.set(key, rim)
    return rim
  }

  return tiles.filter(c => c.terrain === 'cliff' && rock(c.tile.x, c.tile.y)).map(({ tile, id }) => {
    const { x, y } = tile
    const back = corner(x, y), front = corner(x + 1, y + 1)
    const left = corner(x, y + 1), right = corner(x + 1, y)
    const faces: Face[] = []
    if (!rock(x, y + 1)) faces.push(fracture(left, front, true))
    if (!rock(x + 1, y)) faces.push(fracture(front, right, false))
    const nw = !rock(x - 1, y), ne = !rock(x, y - 1)
    const sheltered = !upper && !nw && !ne && rock(x - 1, y - 1)
    const at = project(tile)
    const seed = Math.abs(Math.imul(at.x + 59, 73856093) ^ Math.imul(at.y - 23, 19349663)) >>> 9
    // 大片岩頂用跨格的疏密變化留下空隙，保留風口和細長山脊的輪廓。
    const patch = Math.sin(x * .86 - y * .53) + Math.cos(x * .45 + y * 1.08)
    const density = id === 'canyon' ? (sheltered ? .95 : .41) : (sheltered && !faces.length ? .21 : .39)
    const growth = !upper && (seed % 101) / 101 < density + patch * .16
    return { at, id, back, front, left, right, faces, nw, ne, sheltered, seed, growth }
  }).sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
}

type Brush = CanvasRenderingContext2D

/** 紋理以世界像素作原點，按面向斜切岩層。分塊、鏡頭與裝置密度不改變相位。 */
function bedding(ctx: Brush, source: HTMLImageElement, width: number, slope: number, compression: number) {
  const scale = width / source.width
  const pattern = ctx.createPattern(source, 'repeat')!
  pattern.setTransform({ a: scale, b: scale * slope, d: scale * compression })
  return pattern
}

function wall(ctx: Brush, { a, b, lit, edge }: Face, stone: CanvasPattern, dry: boolean) {
  const top = a.y - a.rise
  const dx = b.x - a.x, dy = b.y - b.rise - top
  const path = new Path2D()
  path.moveTo(a.x, top)
  for (const v of edge) path.lineTo(v.x, v.y - v.rise - .6)
  for (let i = edge.length - 1; i >= 0; i--) path.lineTo(edge[i].x, edge[i].y)
  path.closePath()
  ctx.fillStyle = stone
  ctx.fill(path)

  const slope = dy / dx, depth = (a.rise + b.rise) / (2 * (1 + slope * slope))
  const shade = ctx.createLinearGradient(a.x, top, a.x - depth * slope, top + depth)
  shade.addColorStop(0, lit ? '#ffe6b457' : '#d0bb9536')
  shade.addColorStop(.11, lit ? (dry ? '#bb4c163d' : '#38221938') : (dry ? '#6a2a1366' : '#17141c7d'))
  shade.addColorStop(.47, lit ? (dry ? '#d760205e' : '#5060711a') : (dry ? '#66250155' : '#11182957'))
  shade.addColorStop(1, '#140f12ba')
  ctx.fillStyle = shade
  ctx.fill(path)
}

type ImageSource = (key: string) => HTMLImageElement

function outcrop(ctx: Brush, atlas: HTMLImageElement, x: number, y: number, w: number, h: number,
  secondRow: boolean, variant: number, seed: number) {
  const sw = atlas.width / 3, sh = atlas.height / 2
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = secondRow && !variant ? '#190e0d3c' : '#190e0d6b'
  ctx.beginPath()
  ctx.ellipse(w * .04, -h * .16, w * .41, h * .18, 0, 0, 2 * Math.PI)
  ctx.fill()
  if (seed % 5 < 2) ctx.scale(-1, 1)
  ctx.drawImage(atlas, variant * sw, secondRow ? sh : 0, sw, sh, -w / 2, -h * .89, w, h)
  ctx.restore()
}

/** 只在地面建立時烘焙。外緣貼近谷底，較高的岩階退到山體內，保留後方角色和道路的點擊空間。 */
export function paintEscarpments(ctx: Brush, map: GameMap, tiles: Ground, image: ImageSource,
  regions?: Regions) {
  const foothills = planEscarpments(map, tiles, regions)
  if (!foothills.length) return
  terrace(ctx, foothills, image, false)
  const shelf = planEscarpments(map, tiles, regions, true)
  if (shelf.length) terrace(ctx, shelf, image, true)
  const rocks = image('props/ridge-growth'), flora = image('props/bank-flora')
  for (const { at, id, sheltered, faces, seed, growth } of foothills) {
    const dry = id === 'canyon'
    if (growth) {
      const w = sheltered ? (dry ? 56 : 36) + seed % 30 : 24 + seed % 22
      const z = sheltered ? 10 + seed % 9 : 7 + seed % 6
      const h = Math.min(w * .77, (sheltered ? 56 : 30) - z)
      const variant = (seed >>> 3) % 3
      outcrop(ctx, rocks, at.x + seed % 13 - 6, at.y - z, w, h, dry, variant, seed)
    }
    if (!dry && (seed >>> 5) % 7 < (sheltered ? 1 : 2)) {
      const flowers = seed % 3 > 0
      const w = (flowers ? 16 : 22) + seed % 14
      const offset = growth ? (seed % 2 ? 14 : -14) : 0
      outcrop(ctx, flora, at.x + offset, at.y - (sheltered ? 13 : 6), w, w * .72, flowers, flowers ? 0 : 1, seed)
    }
    for (const { edge, lit } of faces) {
      const fissure = seed ^ (lit ? 713 : 2777)
      if (fissure % 5 < 2) continue
      const foot = edge[1 + fissure % 7]
      const w = 9 + fissure % 30
      outcrop(ctx, rocks, foot.x, foot.y + 3, w, w * .68,
        dry, [0, 1, 1, 1, 2][(fissure >>> 3) % 5], fissure)
    }
  }
}

function terrace(ctx: Brush, ridge: ReturnType<typeof planEscarpments>, image: ImageSource, upper: boolean) {
  ctx.save()
  const source = image('terrain/strata')
  const crown = bedding(ctx, source, upper ? 176 : 273, upper ? .11 : -.09, .48)
  const light = bedding(ctx, source, 206, .36, .92), dark = bedding(ctx, source, 244, -.44, 1)
  const base = new Path2D(), green = new Path2D(), rust = new Path2D()
  function brokenEdge(cap: Path2D, a: Rim, b: Rim) {
    for (let i = 1; i < 10; i++) {
      const t = i / 10, x = a.x + (b.x - a.x) * t
      const y = a.y - a.rise + (b.y - b.rise - a.y + a.rise) * t
      const notch = (2.6 + 2.5 * Math.cos(a.x * .52 + b.y * .21)) * Math.sin(t * Math.PI)
      // 蝕溝止於坡腳之前，低矮岩階也要覆蓋整個基座。
      const foot = a.y + (b.y - a.y) * t
      const crest = y + notch + 1.2 * Math.sin(y + x * .54) + 1.4 * Math.sin(x * .19 + y * .15)
      cap.lineTo(x, Math.min(crest, foot - .8))
    }
  }
  for (const { back, right, front, left, id, nw, ne, faces } of ridge) {
    const cap = id === 'canyon' ? rust : green
    base.moveTo(back.x, back.y)
    cap.moveTo(back.x, back.y - back.rise)
    if (ne) brokenEdge(cap, back, right)
    for (const p of [right, front, left]) {
      const face = faces.find(f => f.a === p)
      if (face) {
        for (let i = face.edge.length - 2; i > 0; i--) {
          const v = face.edge[i]
          base.lineTo(v.x, v.y)
          cap.lineTo(v.x, v.y - v.rise)
        }
      }
      base.lineTo(p.x, p.y)
      cap.lineTo(p.x, p.y - p.rise)
    }
    if (nw) brokenEdge(cap, left, back)
    base.closePath()
    cap.closePath()
  }

  ctx.save()
  ctx.fillStyle = '#211714'
  ctx.shadowColor = '#100c10c4'
  ctx.shadowBlur = upper ? 6 : 11
  ctx.shadowOffsetX = upper ? 4 : 9
  ctx.shadowOffsetY = upper ? 5 : 12
  ctx.fill(base)
  ctx.shadowBlur = 5
  ctx.shadowOffsetX = 2
  ctx.shadowOffsetY = 4
  ctx.fill(base)
  ctx.restore()

  for (const cap of [green, rust]) {
    ctx.fillStyle = crown
    ctx.fill(cap)
    ctx.fillStyle = cap === rust ? (upper ? '#f6a56178' : '#d9723c4f') : (upper ? '#cfc17b57' : '#8b9b5925')
    ctx.fill(cap)
  }
  for (const cap of [green, rust]) {
    ctx.save()
    ctx.clip(cap)
    const dry = cap === rust
    ctx.globalAlpha = dry ? .26 : upper ? .49 : .35
    for (const { id, at, back, front } of ridge) {
      if ((id === 'canyon') !== dry) continue
      const v = Math.abs(Math.floor(at.x / 32)) % 3
      const key = dry ? 'terrain/rubble-' + v : 'terrain/grass-' + v
      ctx.drawImage(image(key), at.x - 39, at.y - (back.rise + front.rise) / 2 - 16, 78, 32)
    }
    ctx.restore()
  }
  for (const { faces, id } of ridge) {
    for (const face of faces) wall(ctx, face, face.lit ? light : dark, id === 'canyon')
  }
  ctx.restore()
}
