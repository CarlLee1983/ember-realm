import type Phaser from 'phaser'
import { expect, test, vi } from 'vitest'
import { isWalkable, type Point } from '../core/map'
import { physicalMap, toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { blockFloors } from '../data/art'
import { LandscapeLayout, paintExterior, sceneryRegions } from './landscape-layout'
import { LandscapePaint } from './landscape-mix'
import { span } from './landscape-stream'
import { project } from './iso'

test('整片大陸的實體建物與副本門由唯一區塊擁有，城門新路不放回原有石牆', () => {
  const outdoors = withOverland(world)
  const map = physicalMap(outdoors, 'town')
  const layout = new LandscapeLayout(outdoors, map)
  const expected: string[] = [], actual: string[] = [], portals: string[] = []
  const chunks = new Map<string, { x: number, y: number }>()
  for (const r of sceneryRegions(outdoors)) {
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
  // 據點蓋住野外的那一塊只歸據點，不能兩邊各放一座建物。
  expect(new Set(actual).size).toBe(actual.length)
  expect(actual.sort()).toEqual([...new Set(expected)].sort())
  expect(portals.sort()).toEqual(map.portals.map(p => p.to).sort())
  expect(new Set(portals)).toEqual(new Set(['dungeon', 'highlands', 'mine', 'temple']))
})

/** 只記下畫布呼叫與參數；貼圖與子畫布都用名稱代表。 */
function recorder(log: unknown[], tag: string): CanvasRenderingContext2D {
  const set: Record<string, unknown> = {}
  return new Proxy(set, {
    get: (_, name: string) => set[name] ?? ((...args: unknown[]) => {
      if (name === 'createImageData') return { data: new Uint8ClampedArray(Number(args[0]) * Number(args[1]) * 4) }
      log.push([tag, name, ...args.map(arg => ArrayBuffer.isView((arg as ImageData).data) ? Array.from((arg as ImageData).data).join() : typeof arg === 'object' ? (arg as { tag?: string })?.tag : arg)])
      return recorder(log, tag + '.' + name)
    }),
  }) as unknown as CanvasRenderingContext2D
}

test('接道列只多出路面：兩側斷崖仍畫成大陸外圍，地面鋪底的疊色與取景跟沒有接道列時一模一樣', () => {
  const image = (key: string) => ({ tag: key, width: 1536, height: 768 }) as unknown as HTMLImageElement
  let log: unknown[] = []
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => recorder(log, 'buffer') }) })
  const field = world.maps.field!
  const outdoors = withOverland(world)
  const bare = withOverland({ ...world, maps: { ...world.maps, field: { ...field, height: field.height - 4, terrain: field.terrain.slice(0, -4) } } })
  const map = physicalMap(outdoors, 'town')
  const scene = { textures: { get: (key: string) => ({ getSourceImage: () => image(key) }) } } as unknown as Phaser.Scene
  for (const at of [toWorld(outdoors, 'field', { x: 2, y: 57 })]) {
    const point = project(at)
    const chunk = { x: Math.floor(point.x / span) * span, y: Math.floor(point.y / span) * span }
    const [seen, expected] = [outdoors, bare].map(realm => {
      log = []
      const section = new LandscapeLayout(realm, map).section(chunk)
      new LandscapePaint(realm, scene).paint(recorder(log, 'ground'), chunk, map)
      paintExterior(recorder(log, 'exterior'), section, realm, map, image)
      return { exterior: section.exterior, log }
    })
    expect(seen!.exterior).toContainEqual(at)
    // 經 JSON 抹平 -0 與 0：兩者畫出來一樣。
    expect(JSON.parse(JSON.stringify(seen))).toEqual(JSON.parse(JSON.stringify(expected)))
  }
  vi.unstubAllGlobals()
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
  for (let y = 5; y <= 50; y++) {
    const p = project(toWorld(withOverland(world), 'field', { x: -1, y }))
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
  const slope = Array.from({ length: 15 }, (_, i) => project(toWorld(withOverland(world), 'field', { x: -2, y: 13 + i })))
  const chunkOf = (p: Point) => draw(Math.floor(p.x / span) * span, Math.floor(p.y / span) * span)
  const sprites = slope.flatMap(p => chunkOf(p).sprites)
  const widened = slope.filter(p => chunkOf(p).rims.some(r => contains(r, p)))
  expect(widened.length).toBeGreaterThan(0)
  expect(widened.length).toBeLessThan(slope.length)
  expect(sprites.some(s => s.key === 'props/bank-flora')).toBe(true)
})

test('外圍岩叢跨區塊接續，兩段聯外道路與鄰近通行格都不被遮住', () => {
  const draw = exteriorScene()
  const outdoors = withOverland(world)
  for (const road of [toWorld(outdoors, 'field', { x: 9, y: 57 }), toWorld(outdoors, 'wastes', { x: 90, y: 2 })]) {
    const p = project(road)
    const { sprites } = draw(Math.floor(p.x / span) * span, Math.floor(p.y / span) * span)
    expect(sprites.some(s => s.key === 'props/ridge-growth')).toBe(true)
  }
  // 爐火鎮北面，穿越兩張畫布的岩叢在兩側必須同圖、同位置、同順序。
  const north = project(toWorld(outdoors, 'town', { x: 10, y: -4 }))
  const edge = Math.round(north.x / span) * span, top = Math.floor(north.y / span) * span
  const crossing = (x: number) => draw(x, top).sprites.filter(s => s.left < edge && s.right > edge
    && s.bottom > top && s.top < top + span)
  const left = crossing(edge - span)
  expect(left.some(s => s.key === 'props/ridge-growth')).toBe(true)
  expect(crossing(edge)).toEqual(left)
})
