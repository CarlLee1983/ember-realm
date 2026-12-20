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
  const strokes: { points: Point[]; alpha: number; color: number }[] = []
  let alpha = 1
  let color = 0
  const ground = {
    setDepth() { return this },
    clear() { strokes.length = 0 },
    fillStyle() { return this },
    fillPoints() { return this },
    lineStyle(_width: number, tint: number, opacity: number) {
      color = tint
      alpha = opacity
      return this
    },
    strokePoints(points: Point[]) { strokes.push({ points, alpha, color }); return this },
  }
  const warning = new CastWarning({ add: { graphics: () => ground } } as unknown as Phaser.Scene)
  return { warning, strokes }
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
  expect(end[1]).toBeLessThan(start[1])
})

const breath = {
  name: '獄火吐息', castMs: 1200, remainingMs: 1200,
  tiles: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }],
}

it('減少動態時預警固定，施法中斷後連同預警格一起清除', () => {
  vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  const { warning, strokes } = stage()
  warning.onEvent({ type: 'monster-spell-started', monsterId: caster.id, ...breath,
    center: breath.tiles[0], shape: { kind: 'line', width: 1, length: 4, maxTargets: 4 } })
  expect(warning.tiles).toEqual([])
  warning.update([{ ...caster, casting: breath }])
  const initial = [...strokes]
  warning.update([{ ...caster, casting: { ...breath, remainingMs: 50 } }])
  expect(strokes).toEqual(initial)
  expect(warning.tiles).toEqual(breath.tiles)
  warning.update([caster])
  expect(strokes).toEqual([])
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
  expect(ice[1]).not.toBe(fire[1])
})
