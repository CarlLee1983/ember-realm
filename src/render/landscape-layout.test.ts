import type Phaser from 'phaser'
import { expect, test, vi } from 'vitest'
import { isWalkable, type Point } from '../core/map'
import { outdoorRegions, physicalMap, toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { blockFloors } from '../data/art'
import { LandscapeLayout, paintExterior, paintReefs, withCoast, type LandscapeSection } from './landscape-layout'
import { seaMarks } from './map-decor'
import { planWatercourses } from './watercourse'
import { LandscapePaint } from './landscape-mix'
import { span } from './landscape-stream'
import { project, unproject } from './iso'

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
  // 據點蓋住野外的那一塊只歸據點，不能兩邊各放一座建物。
  expect(new Set(actual).size).toBe(actual.length)
  expect(actual.sort()).toEqual([...new Set(expected)].sort())
  expect(portals.sort()).toEqual(map.portals.map(p => p.to).sort())
  expect(new Set(portals)).toEqual(new Set(['dungeon', 'mine', 'sluice', 'temple', 'tower']))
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

test('爐火鎮西側連續 20 格都有岩緣，緊鄰的通行格心保留', () => {
  const draw = exteriorScene()
  const chunks = new Map<string, Point[][]>()
  for (let y = 0; y < 20; y++) {
    const p = project(toWorld(withOverland(world), 'town', { x: -1, y }))
    const left = Math.floor(p.x / span) * span, top = Math.floor(p.y / span) * span
    const key = left + ',' + top
    if (!chunks.has(key)) chunks.set(key, draw(left, top).rims)
    const rims = chunks.get(key)!
    expect(rims.some(r => contains(r, p)), '爐火鎮西側 y=' + y).toBe(true)
    if (p.x === left) {
      const other = draw(left - span, top).rims
      expect(other.filter(r => contains(r, p))).toEqual(rims.filter(r => contains(r, p)))
    }
  }
})

test('爐火鎮西側的岩坡向外展寬後收窄，草叢接上外側樹林', () => {
  const draw = exteriorScene()
  const slope = Array.from({ length: 15 }, (_, i) => project(toWorld(withOverland(world), 'town', { x: -2, y: 3 + i })))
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
  for (const road of [toWorld(outdoors, 'town', { x: 1, y: 9 }), toWorld(outdoors, 'field', { x: 41, y: 1 })]) {
    const p = project(road)
    const { sprites } = draw(Math.floor(p.x / span) * span, Math.floor(p.y / span) * span)
    expect(sprites.some(s => s.key === 'props/ridge-growth')).toBe(true)
  }
  // 爐火鎮北面，穿越兩張畫布的岩叢在兩側必須同圖、同位置、同順序。
  const north = project(toWorld(outdoors, 'town', { x: 16, y: -4 }))
  const edge = Math.round(north.x / span) * span, top = Math.floor(north.y / span) * span
  const crossing = (x: number) => draw(x, top).sprites.filter(s => s.left < edge && s.right > edge
    && s.bottom > top && s.top < top + span)
  const left = crossing(edge - span)
  expect(left.some(s => s.key === 'props/ridge-growth')).toBe(true)
  expect(crossing(edge)).toEqual(left)
})

test('海岸地區外圍畫成海，內陸地區外圍仍是峭壁', () => {
  const outdoors = withOverland(world)
  const map = physicalMap(outdoors, 'town')
  const shore = withCoast(outdoors, map)
  // 水岸快取以 terrain 為鍵，回戶外要拿到同一份。
  expect(withCoast(outdoors, map).terrain).toBe(shore.terrain)
  const kind = (id: string, x: number, y: number) => {
    const tile = toWorld(outdoors, id, { x, y })
    return shore.terrain[tile.y]?.[tile.x]
  }
  // 引燈港東側、鹽風灘與船塢之間的圖外格。
  expect(kind('port', 30, 5)).toBe('water')
  expect(kind('dock', 48, 10)).toBe('water')
  // 爐火鎮西側與高地北側。
  expect(kind('town', -2, 10)).toBe('cliff')
  expect(kind('highlands', 40, -0)).toBe(world.maps.highlands.terrain[0][40])
  expect(shore.terrain[0]).not.toContain('water')
})

test('圖外的海超出實體圖也畫成水，不再長岩叢', () => {
  const outdoors = withOverland(world)
  const shore = withCoast(outdoors, physicalMap(outdoors, 'town'))
  const layout = new LandscapeLayout(outdoors, shore)
  // 船塢西側棧橋外，超出大陸左緣。
  const tile = toWorld(outdoors, 'dock', { x: -4, y: 17 })
  const p = project(tile)
  const section = layout.section({ x: Math.floor(p.x / span) * span, y: Math.floor(p.y / span) * span })
  expect(section.ground.find(cell => cell.tile.x === tile.x && cell.tile.y === tile.y)).toMatchObject({ id: 'dock', terrain: 'water', owned: true })
  expect(section.exterior.filter(t => t.x === tile.x && t.y === tile.y)).toEqual([])
  // 超出實體圖的海格不另外描一片水塘。
  const inside = section.ground.filter(cell => shore.terrain[cell.tile.y]?.[cell.tile.x] !== undefined)
  expect(planWatercourses(shore, section.ground)).toEqual(planWatercourses(shore, inside))
})

test('外海礁岩離可走格至少四格、離海上物件至少五格', () => {
  const outdoors = withOverland(world)
  const map = withCoast(outdoors, physicalMap(outdoors, 'town'))
  const layout = new LandscapeLayout(outdoors, map)
  const marks = ['port', 'shoal', 'dock'].flatMap(id => seaMarks(id).map(mark => toWorld(outdoors, id, mark)))
  const rocks: { x: number; y: number }[] = []
  let at = { x: 0, y: 0 }
  const ctx = {
    save() {}, restore() {}, scale() {},
    translate: (x: number, y: number) => { at = { x, y } },
    drawImage: () => { rocks.push(unproject(at)) },
  } as unknown as CanvasRenderingContext2D
  // 掃過三張海岸圖周圍的每一塊畫布。
  const chunks = new Map<string, { x: number; y: number }>()
  for (const id of ['port', 'shoal', 'dock']) {
    for (let y = -4; y < world.maps[id].height + 4; y += 3) {
      for (let x = -4; x < world.maps[id].width + 4; x += 3) {
        const p = project(toWorld(outdoors, id, { x, y }))
        const chunk = { x: Math.floor(p.x / span) * span, y: Math.floor(p.y / span) * span }
        chunks.set(`${chunk.x},${chunk.y}`, chunk)
      }
    }
  }
  for (const chunk of chunks.values()) {
    paintReefs(ctx, layout.section(chunk), outdoors, map, () => ({ width: 1536, height: 768 }) as HTMLImageElement)
  }
  expect(rocks.length).toBeGreaterThan(5)
  for (const rock of rocks) {
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = -3; dy <= 3; dy++) expect(isWalkable(map, { x: rock.x + dx, y: rock.y + dy })).toBe(false)
    }
    for (const mark of marks) expect(Math.max(Math.abs(mark.x - rock.x), Math.abs(mark.y - rock.y))).toBeGreaterThanOrEqual(5)
  }
  // 現有海岸的陸地周圍剛好沒有候選礁岩，另在一顆礁岩三格外放一塊陸地。
  const rock = rocks.find(at => map.terrain[at.y]?.[at.x + 3] !== undefined)!
  const terrain = map.terrain.map((row, y) => row.map((kind, x) => (x === rock.x + 3 && y === rock.y ? 'stone' as const : kind)))
  const before = rocks.length
  paintReefs(ctx, { sea: [rock] } as unknown as LandscapeSection, outdoors, { ...map, terrain },
    () => ({ width: 1536, height: 768 }) as HTMLImageElement)
  expect(rocks.length).toBe(before)
})
