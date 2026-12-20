import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import type { Point } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { CastWarning } from './cast-warning'
import { unproject } from './iso'
import * as motion from './field-motion'

vi.mock('phaser', () => ({ default: { Math: { Vector2: class {
  constructor(public x: number, public y: number) {}
} } } }))

afterEach(() => { vi.restoreAllMocks() })

function stage() {
  const fills: { points: Point[]; alpha: number }[] = []
  const strokes: { points: Point[]; alpha: number; color: number }[] = []
  let alpha = 1
  let color = 0
  const ground = {
    setDepth() { return this },
    clear() { strokes.length = fills.length = 0 },
    fillStyle(_tint: number, opacity: number) { alpha = opacity; return this },
    fillPoints(points: Point[]) { fills.push({ points, alpha }); return this },
    lineStyle(_width: number, tint: number, opacity: number) {
      color = tint
      alpha = opacity
      return this
    },
    strokePoints(points: Point[]) { strokes.push({ points, alpha, color }); return this },
  }
  const warning = new CastWarning({ add: { graphics: () => ground } } as unknown as Phaser.Scene)
  return { warning, strokes, fills }
}

const caster: MonsterSnapshot = {
  x: 0, y: 0, id: 1, kind: 'hellhound', name: '地獄犬', behaviour: 'aggressive',
  boss: false, tame: false, hp: 10, maxHp: 10, mode: 'aggro', statuses: [], casting: null,
}

it('前搖倒數只縮緊內圈，危險格外框保持原尺寸', () => {
  const { warning, strokes } = stage()
  const widths = (remainingMs: number) => {
    warning.update([{ ...caster, casting: { name: '震地', castMs: 1000, remainingMs, tiles: [{ x: 0, y: 0 }] } }])
    return strokes.map(({ points }) => {
      const xs = points.map(p => p.x)
      return Math.max(...xs) - Math.min(...xs)
    }).sort((a, b) => b - a)
  }
  const start = widths(1000)
  const end = widths(50)
  expect(end[0]).toBe(start[0])
  expect(end.at(-1)!).toBeLessThan(start.at(-1)!)
})

const breath = {
  name: '獄火吐息', castMs: 1200, remainingMs: 1200,
  tiles: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }],
}

it('減少動態時預警固定，施法中斷後連同預警格一起清除', () => {
  vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  const { warning, strokes, fills } = stage()
  warning.onEvent({ type: 'monster-spell-started', monsterId: caster.id, ...breath,
    center: breath.tiles[0], shape: { kind: 'line', width: 1, length: 4, maxTargets: 4 } })
  expect(warning.tiles).toEqual([])
  warning.update([{ ...caster, casting: breath }])
  const initial = [...strokes]
  const initialFills = [...fills]
  warning.update([{ ...caster, casting: { ...breath, remainingMs: 50 } }])
  expect(strokes).toEqual(initial)
  expect(fills).toEqual(initialFills)
  expect(warning.tiles).toEqual(breath.tiles)
  warning.update([caster])
  expect(strokes).toEqual([])
  expect(fills).toEqual([])
  expect(warning.tiles).toEqual([])
  expect(warning.started).toBe(1)
})

it.each([1, -1])('獄火吐息每格的箭尖都背離施法者，朝向危險路徑（方向 %i）', sign => {
  const { warning, strokes } = stage()
  const tiles = breath.tiles.map(({ x }) => ({ x: sign * x, y: 0 }))
  warning.update([{ ...caster, casting: { ...breath, tiles } }])
  const arrows = () => strokes.filter(({ points }) => points.length === 3)
  const brightest = () => unproject(arrows().sort((a, b) => b.alpha - a.alpha)[0].points[1])
  expect(new Set(arrows().map(({ points }) => unproject(points[1]).x))).toEqual(new Set(tiles.map(tile => tile.x)))
  for (const { points: [a, tip, b] } of arrows()) {
    expect(sign * (tip.x - (a.x + b.x) / 2)).toBeGreaterThan(0)
    expect(sign * (tip.y - (a.y + b.y) / 2)).toBeGreaterThan(0)
  }
  expect(brightest()).toEqual(tiles[0])
  warning.update([{ ...caster, casting: { ...breath, tiles, remainingMs: 50 } }])
  expect(brightest()).toEqual(tiles[3])
})

it('同一敵人的火焰與冰緩用不同內圈色，外框維持同一警示色', () => {
  const { warning, strokes } = stage()
  const colors = (name: string) => {
    warning.update([{ ...caster, kind: 'ash-priest', casting: { ...breath, name, tiles: [breath.tiles[0]] } }])
    return strokes.map(stroke => stroke.color)
  }
  const fire = colors('灰燼禱言')
  const ice = colors('滯燼詛咒')
  expect(ice[0]).toBe(fire[0])
  expect(ice.at(-1)).not.toBe(fire.at(-1))
})

it('九乘九只鋪一片薄霧、描完整外緣，中央留一圈等角倒數波紋', () => {
  const { warning, strokes, fills } = stage()
  const tiles = Array.from({ length: 81 }, (_, i) => ({ x: i % 9 - 4, y: Math.floor(i / 9) - 4 }))
  warning.update([{ ...caster, casting: { ...breath, name: '震地', tiles } }])
  expect(warning.tiles).toEqual(tiles)
  expect(fills.length).toBe(1)
  expect(fills[0].alpha).toBeLessThan(.25)
  expect(fills[0].points).toEqual([
    { x: 0, y: -144 }, { x: 288, y: 0 }, { x: 0, y: 144 }, { x: -288, y: 0 },
  ])
  const rims = strokes.filter(s => s.points.length <= 4)
  expect(rims.length).toBeGreaterThan(0)
  for (const rim of rims) expect(rim.points).toEqual(fills[0].points)
  const waves = strokes.filter(s => s.points.length > 4)
  expect(waves.length).toBeGreaterThan(0)
  for (const { points } of waves) {
    const radius = Math.max(...points.map(p => p.x))
    expect(radius).toBeGreaterThan(100)
    for (const p of points) expect(Math.hypot(p.x, 2 * p.y)).toBeCloseTo(radius)
  }
})

it('牆角切邊、中空與斜向吐息同時出現，只鋪受擊格，內側共邊不描線', () => {
  const { warning, strokes, fills } = stage()
  const tiles = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 },
    { x: 0, y: 1 },                 { x: 2, y: 1 },
    { x: 0, y: 2 }, { x: 1, y: 2 },
  ]
  const diagonal = [{ x: 4, y: 4 }, { x: 5, y: 5 }]
  const second = { ...caster, id: 2, casting: { ...breath, tiles: diagonal } }
  warning.update([{ ...caster, casting: { ...breath, name: '震地', tiles } }, second])
  expect(warning.tiles).toEqual([...tiles, ...diagonal])
  const covered = () => {
    const cells = []
    for (const { points } of fills) {
      const [from, , to] = points.map(p => ({
        x: (p.x + 2 * p.y) / 64 + .5, y: (2 * p.y - p.x) / 64 + .5,
      }))
      for (let y = from.y; y < to.y; y++)
        for (let x = from.x; x < to.x; x++) cells.push({ x, y })
    }
    return cells
  }
  expect(covered()).toEqual(expect.arrayContaining([...tiles, ...diagonal]))
  expect(covered()).toHaveLength(tiles.length + diagonal.length)
  expect(strokes.some(s => s.points.length === 2)).toBe(true)
  for (const { points } of strokes) {
    if (points.length > 4) {
      for (const point of points) {
        const { x, y } = unproject(point)
        expect(tiles.some(t => t.x === x && t.y === y)).toBe(true)
      }
    } else if (points.length === 2) {
      const [a, b] = points
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const sides = [-1, 1].map(d => unproject({ x: mid.x + d, y: mid.y }))
      expect(sides.filter(p => warning.tiles.some(t => t.x === p.x && t.y === p.y))).toHaveLength(1)
    }
  }
  warning.update([second])
  expect(covered()).toEqual(diagonal)
})
