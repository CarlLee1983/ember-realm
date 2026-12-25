import { expect, test } from 'vitest'
import { toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { project } from './iso'
import { landscapeMix } from './landscape-mix'

test('兩條新路與東西接壤都會漸換地景，外圍也有完整底圖', () => {
  const outdoors = withOverland(world)
  for (const [a, b, x, y] of [
    // 荒原與灰冠堡的接壤取南段，避開北邊灰沼的漸層。票 19 放回 field 與 highlands 的接壤。
    ['field', 'ferry', 9.5, 57.5], ['wastes', 'keep', 97.5, 8], ['wastes', 'marsh', 90, -.5],
  ] as const) {
    const mid = landscapeMix(outdoors, project(toWorld(outdoors, a, { x, y }))).weights
    expect(mid[a], a).toBeCloseTo(.5)
    expect(mid[b], b).toBeCloseTo(.5)
  }
  // 灰冠堡蓋住灰沼的那一塊只用據點自己的地景。
  const inside = landscapeMix(outdoors, project(toWorld(outdoors, 'keep', { x: 20, y: 4 }))).weights
  expect(inside.keep).toBeCloseTo(1)
  expect(inside.marsh).toBeCloseTo(0)
  const edge = landscapeMix(outdoors, project(toWorld(outdoors, 'ferry', { x: -18.75, y: 13 }))).weights
  expect(Object.values(edge).reduce((n, w) => n + w, 0)).toBeCloseTo(1)
})
