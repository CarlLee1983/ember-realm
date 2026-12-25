import { expect, test } from 'vitest'
import { toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { project } from './iso'
import { landscapeMix } from './landscape-mix'

test('兩條新路與東西接壤都會漸換地景，外圍也有完整底圖', () => {
  const outdoors = withOverland(world)
  for (const [a, b, x, y] of [
    ['field', 'ferry', 9.5, 57.5], ['wastes', 'keep', 97.5, 1.5], ['field', 'highlands', 35.5, 39],
  ] as const) {
    const mid = landscapeMix(outdoors, project(toWorld(outdoors, a, { x, y }))).weights
    expect(mid[a], a).toBeCloseTo(.5)
    expect(mid[b], b).toBeCloseTo(.5)
  }
  const edge = landscapeMix(outdoors, project(toWorld(outdoors, 'ferry', { x: -18.75, y: 13 }))).weights
  expect(Object.values(edge).reduce((n, w) => n + w, 0)).toBeCloseTo(1)
})
