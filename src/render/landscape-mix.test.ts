import { expect, test } from 'vitest'
import { withOverland } from '../core/overland'
import { world } from '../data/world'
import { project } from './iso'
import { landscapeMix } from './landscape-mix'

test('兩條新路與東西接壤都會漸換地景，外圍也有完整底圖', () => {
  const outdoors = withOverland(world)
  for (const [a, b, x, y] of [
    ['field', 'ferry', 11.5, 77.5], ['wastes', 'keep', 16.5, 157.5], ['field', 'highlands', 37.5, 59],
  ] as const) {
    const mid = landscapeMix(outdoors, project({ x, y })).weights
    expect(mid[a], a).toBeCloseTo(.5)
    expect(mid[b], b).toBeCloseTo(.5)
  }
  const edge = landscapeMix(outdoors, project({ x: -16.75, y: 93 })).weights
  expect(Object.values(edge).reduce((n, w) => n + w, 0)).toBeCloseTo(1)
})
