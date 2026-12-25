import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import { parseMap, type Point } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { CastWarning } from './cast-warning'
import { project, unproject } from './iso'
import * as motion from './field-motion'

vi.mock('phaser', () => ({ default: { Math: { Vector2: class {
  constructor(public x: number, public y: number) {}
} } } }))

afterEach(() => { vi.restoreAllMocks() })

const open = parseMap(Array.from({ length: 12 }, () => '.'.repeat(12)), { x: 0, y: 0 })

function stage() {
  const strokes: { points: Point[]; alpha: number; color: number }[] = []
  const marks: { key: string; x: number; y: number; alpha: number; scale: number; depth: number }[] = []
  const textures = new Map<string, { width: number; height: number; colors: Set<string>; clipped: Point[]; transform: number[] }>()
  let alpha = 1
  let color = 0
  const ground = {
    setDepth() { return this },
    clear() { strokes.length = 0 },
    lineStyle(_width: number, tint: number, opacity: number) {
      color = tint
      alpha = opacity
      return this
    },
    strokePoints(points: Point[]) { strokes.push({ points, alpha, color }); return this },
  }
  const createCanvas = (key: string, width: number, height: number) => {
    const colors = new Set<string>()
    const clipped: Point[] = []
    const transform: number[] = []
    textures.set(key, { width, height, colors, clipped, transform })
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_, name) => (...args: number[]) => {
        if (name === 'rect') clipped.push({ x: args[0] + .5, y: args[1] + .5 })
        if (name === 'setTransform') transform.splice(0, 6, ...args)
      },
      set: (_, name, value) => {
        if (name === 'strokeStyle' || name === 'fillStyle') colors.add(value)
        return true
      },
    })
    return { key, getContext: () => ctx, refresh() {} }
  }
  const image = (x: number, y: number, key: string) => {
    const mark = { key, x, y, alpha: 1, scale: 1, depth: 0 }
    let destroyed = () => {}
    marks.push(mark)
    return {
      setOrigin() { return this },
      setScale(value: number) { mark.scale = value; return this },
      setDepth(value: number) { mark.depth = value; return this },
      setAlpha(value: number) { mark.alpha = value; return this },
      once(_event: string, done: () => void) { destroyed = done },
      destroy() { marks.splice(marks.indexOf(mark), 1); destroyed() },
    }
  }
  const warning = new CastWarning({
    add: { graphics: () => ground, image }, textures: { createCanvas, remove: (key: string) => textures.delete(key) },
  } as unknown as Phaser.Scene)
  const update = (monsters: MonsterSnapshot[], map = open) => warning.update(monsters, map)
  return { warning, update, strokes, marks, textures }
}

const caster: MonsterSnapshot = {
  x: 0, y: 0, id: 1, kind: 'hellhound', name: '地獄犬', behaviour: 'aggressive',
  boss: false, tame: false, hp: 10, maxHp: 10, mode: 'aggro', statuses: [], casting: null,
}

it('前搖倒數縮緊內圈，地面痕跡只畫一次、範圍不變', () => {
  const { update, strokes, marks, textures } = stage()
  const widths = (remainingMs: number) => {
    update([{ ...caster, casting: { name: '震地', castMs: 1000, remainingMs, tiles: [{ x: 0, y: 0 }] } }])
    return strokes.map(({ points }) => {
      const xs = points.map(p => p.x)
      return Math.max(...xs) - Math.min(...xs)
    }).sort((a, b) => b - a)
  }
  const start = widths(1000)
  const [first] = marks
  const early = first.alpha
  const end = widths(50)
  expect(end.at(-1)!).toBeLessThan(start.at(-1)!)
  expect(marks).toEqual([first])
  expect(textures.size).toBe(1)
  expect(first.alpha).toBeGreaterThan(early)
})

const breath = {
  name: '獄火吐息', castMs: 1200, remainingMs: 1200,
  tiles: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }],
}

it('減少動態時預警固定，施法中斷後連同預警格一起清除', () => {
  vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  const { warning, update, strokes, marks, textures } = stage()
  warning.onEvent({ type: 'monster-spell-started', monsterId: caster.id, ...breath,
    center: breath.tiles[0], shape: { kind: 'line', width: 1, length: 4, maxTargets: 4 } })
  expect(warning.tiles).toEqual([])
  update([{ ...caster, casting: breath }])
  const initial = [...strokes]
  const initialMark = { ...marks[0] }
  update([{ ...caster, casting: { ...breath, remainingMs: 50 } }])
  expect(strokes).toEqual(initial)
  expect(marks).toEqual([initialMark])
  expect(warning.tiles).toEqual(breath.tiles)
  update([caster])
  expect(strokes).toEqual([])
  expect(marks).toEqual([])
  expect(textures.size).toBe(0)
  expect(warning.tiles).toEqual([])
  expect(warning.started).toBe(1)
})

it.each([1, -1])('獄火吐息每格的箭尖都背離施法者，朝向危險路徑（方向 %i）', sign => {
  const { update, strokes } = stage()
  const tiles = breath.tiles.map(({ x }) => ({ x: sign * x, y: 0 }))
  update([{ ...caster, casting: { ...breath, tiles } }])
  const arrows = () => strokes.filter(({ points }) => points.length === 3)
  const brightest = () => unproject(arrows().sort((a, b) => b.alpha - a.alpha)[0].points[1])
  expect(new Set(arrows().map(({ points }) => unproject(points[1]).x))).toEqual(new Set(tiles.map(tile => tile.x)))
  for (const { points: [a, tip, b] } of arrows()) {
    expect(sign * (tip.x - (a.x + b.x) / 2)).toBeGreaterThan(0)
    expect(sign * (tip.y - (a.y + b.y) / 2)).toBeGreaterThan(0)
  }
  expect(brightest()).toEqual(tiles[0])
  update([{ ...caster, casting: { ...breath, tiles, remainingMs: 50 } }])
  expect(brightest()).toEqual(tiles[3])
})

it('同一敵人的火焰與冰緩，地面痕跡與倒數圈都換成各自的顏色，沒有共用的紅框', () => {
  const { update, strokes, marks, textures } = stage()
  const colors = (name: string) => {
    update([{ ...caster, kind: 'ash-priest', casting: { ...breath, name, tiles: [breath.tiles[0]] } }])
    return [...textures.get(marks[0].key)!.colors, ...strokes.map(stroke => stroke.color)]
  }
  const fire = colors('灰燼禱言')
  const ice = colors('滯燼詛咒')
  expect(fire).toContain('#ffa54f')
  expect(ice).toContain('#ace4ff')
  expect(fire.filter(color => ice.includes(color))).toEqual([])
})

it('痕跡貼齊受擊範圍，牆與地圖外不畫，但預警格仍完整回報', () => {
  const { warning, update, marks, textures } = stage()
  const map = parseMap(['...', '.#.', '...'], { x: 0, y: 0 })
  const tiles = Array.from({ length: 12 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3) }))
  update([{ ...caster, casting: { ...breath, name: '震地', tiles } }], map)
  expect(warning.tiles).toEqual(tiles)
  // 三乘四格：世界寬 224、高 112，每世界像素兩個圖素。
  expect(marks[0]).toMatchObject({ x: -128, y: -16 })
  const { width, height, clipped, transform: [a, b, c, d, e, f] } = textures.get(marks[0].key)!
  for (const tile of tiles) {
    expect({
      x: marks[0].x + (a * tile.x + c * tile.y + e) * marks[0].scale,
      y: marks[0].y + (b * tile.x + d * tile.y + f) * marks[0].scale,
    }).toEqual(project(tile))
  }
  // 地表 -1、首領地紋 -.6 之上，倒數圈 0 之下。
  expect(marks[0].depth).toBeGreaterThan(-.6)
  expect(marks[0].depth).toBeLessThan(0)
  expect([width, height]).toEqual([448, 224])
  expect(clipped).toEqual([
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 },
    { x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 },
  ])
})

it('九乘九中央留一圈等角倒數波紋', () => {
  const { update, strokes } = stage()
  const tiles = Array.from({ length: 81 }, (_, i) => ({ x: i % 9 - 4, y: Math.floor(i / 9) - 4 }))
  update([{ ...caster, casting: { ...breath, name: '震地', tiles } }])
  expect(strokes.length).toBeGreaterThan(0)
  for (const { points } of strokes) {
    const radius = Math.max(...points.map(p => p.x))
    expect(radius).toBeGreaterThan(100)
    for (const p of points) expect(Math.hypot(p.x, 2 * p.y)).toBeCloseTo(radius)
  }
})
