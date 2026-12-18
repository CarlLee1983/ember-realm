import { expect, test } from 'vitest'
import { isWalkable, type Point } from '../core/map'
import { outdoorRegions, physicalMap, toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { blockFloors } from '../data/art'
import { LandscapeLayout, paintExterior } from './landscape-layout'
import { span } from './landscape-stream'
import { project } from './iso'

test('整片大陸的實體建物與副本門由唯一區塊擁有，城門新路不放回原有石牆', () => {
  const outdoors = withOverland(world)
  const map = physicalMap(outdoors, 'town')
  const layout = new LandscapeLayout(outdoors, map)
  const expected: string[] = [], actual: string[] = [], portals: string[] = []
  const chunks = new Map<string, { x: number, y: number }>()
  for (const r of outdoorRegions(outdoors)) {
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + r.width; x++) {
        const point = project({ x, y })
        const i = Math.floor(point.x / span), j = Math.floor(point.y / span)
        chunks.set(`${i},${j}`, { x: i * span, y: j * span })
        if (blockFloors[map.terrain[y][x]]) expected.push(`${x},${y}`)
      }
    }
  }
  for (const chunk of chunks.values()) {
    const section = layout.section(chunk)
    for (const { id, local, size, owned } of section.buildings) {
      if (!owned) continue
      const tile = toWorld(outdoors, id, local)
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) actual.push(`${tile.x + i},${tile.y + j}`)
    }
    for (const p of section.portals) portals.push(p.to)
  }
  expect(actual.sort()).toEqual(expected.sort())
  expect(portals.sort()).toEqual(map.portals.map(p => p.to).sort())
  expect(new Set(portals)).toEqual(new Set(['dungeon', 'mine', 'temple']))
})

function exteriorScene() {
  const outdoors = withOverland(world)
  const map = physicalMap(outdoors, 'town')
  const layout = new LandscapeLayout(outdoors, map)
  function draw(x: number, y: number) {
    const section = layout.section({ x, y })
    const paths = section.ground.filter(cell => isWalkable(map, cell.tile)).map(cell => project(cell.tile))
    const sprites: { key: string; left: number; right: number; top: number; bottom: number; crop: number[] }[] = []
    let cx = 0, cy = 0
    const rims: Point[][] = [], path: Point[][] = []
    const ctx: Partial<CanvasRenderingContext2D> = {
      beginPath() { path.length = 0 },
      closePath() {},
      fill() { rims.push(...path); path.length = 0 },
      createPattern: () => ({ setTransform() {} }),
      moveTo(x, y) { path.push([{ x, y }]) },
      lineTo(x, y) { path[path.length - 1].push({ x, y }) },
      save() {}, restore() {}, scale() {},
      translate(x: number, y: number) { cx = x; cy = y },
      drawImage(img: CanvasImageSource, ...args: number[]) {
        const [dx, dy, w, h] = args.slice(-4)
        const left = cx + dx, top = cy + dy
        sprites.push({ key: 'src' in img ? img.src : '', left, top, right: left + w, bottom: top + h, crop: args.slice(0, -4) })
      },
    }
    paintExterior(ctx as CanvasRenderingContext2D, section, outdoors, map,
      src => ({ src, width: 1536, height: 768 } as HTMLImageElement))
    for (const { left, top, right, bottom } of sprites) {
      // 菱形格心到圖框最近點的距離，以半格為單位。
      const covered = paths.find(p => Math.max(0, left - p.x, p.x - right) / 32
        + Math.max(0, top - p.y, p.y - bottom) / 16 < 1)
      expect(covered).toBeUndefined()
    }
    for (const rim of rims) expect(paths.find(p => contains(rim, p))).toBeUndefined()
    return { sprites, rims }
  }
  return draw
}

function contains(points: Point[], at: Point) {
  let inside = false
  let a = points[points.length - 1]
  for (const b of points) {
    if ((a.y > at.y) !== (b.y > at.y)
      && at.x < a.x + (at.y - a.y) * (b.x - a.x) / (b.y - a.y)) inside = !inside
    a = b
  }
  return inside
}

test('野外西側連續 46 格都有岩緣，緊鄰的通行格心保留', () => {
  const draw = exteriorScene()
  const chunks = new Map<string, Point[][]>()
  for (let y = 25; y <= 70; y++) {
    const p = project({ x: 1, y })
    const left = Math.floor(p.x / span) * span, top = Math.floor(p.y / span) * span
    const key = left + ',' + top
    if (!chunks.has(key)) chunks.set(key, draw(left, top).rims)
    const rims = chunks.get(key)!
    expect(rims.some(r => contains(r, p)), '野外西側 y=' + y).toBe(true)
    if (p.x === left) {
      const other = draw(left - span, top).rims
      expect(other.filter(r => contains(r, p))).toEqual(rims.filter(r => contains(r, p)))
    }
  }
})

test('野外西側的岩坡向外展寬後收窄，草叢接上外側樹林', () => {
  const draw = exteriorScene()
  const { rims, sprites } = draw(-1536, 512)
  const slope = Array.from({ length: 15 }, (_, i) => project({ x: 0, y: 33 + i }))
  const widened = slope.filter(p => rims.some(r => contains(r, p)))
  expect(widened.length).toBeGreaterThan(0)
  expect(widened.length).toBeLessThan(slope.length)
  expect(sprites.some(s => s.key === 'props/bank-flora')).toBe(true)
})

test('外圍岩叢跨區塊接續，兩段聯外道路與鄰近通行格都不被遮住', () => {
  const draw = exteriorScene()
  for (const road of [{ x: 11, y: 77 }, { x: 16, y: 157 }]) {
    const p = project(road)
    const { sprites } = draw(Math.floor(p.x / span) * span, Math.floor(p.y / span) * span)
    expect(sprites.some(s => s.key === 'props/ridge-growth')).toBe(true)
  }
  // 爐火鎮北面，穿越兩張畫布的岩叢在兩側必須同圖、同位置、同順序。
  const crossing = (x: number) => draw(x, -span).sprites.filter(s => s.left < 0 && s.right > 0
    && s.bottom > -span && s.top < 0)
  const left = crossing(-span)
  expect(left.some(s => s.key === 'props/ridge-growth')).toBe(true)
  expect(crossing(0)).toEqual(left)
})
