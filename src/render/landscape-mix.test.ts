import { expect, test } from 'vitest'
import { toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { project } from './iso'
import { landscapeMix } from './landscape-mix'

test('各接壤都會漸換地景，外圍也有完整底圖', () => {
  const outdoors = withOverland(world)
  for (const [a, b, x, y, side = a] of [
    // 荒原與灰冠堡的接壤取南段，避開北邊灰沼的漸層。
    ['field', 'ferry', 35.5, 81.5], // 野外北半鋪的是草坡色票。
    ['field', 'highlands', 71.5, 18, 'meadow'], ['wastes', 'keep', 97.5, 8], ['wastes', 'marsh', 90, -.5],
  ] as const) {
    const mid = landscapeMix(outdoors, project(toWorld(outdoors, a, { x, y }))).weights
    expect(mid[side], side).toBeCloseTo(.5)
    expect(mid[b], b).toBeCloseTo(.5)
  }
  // 灰冠堡蓋住灰沼的那一塊只用據點自己的地景。
  const inside = landscapeMix(outdoors, project(toWorld(outdoors, 'keep', { x: 20, y: 4 }))).weights
  expect(inside.keep).toBeCloseTo(1)
  expect(inside.marsh).toBeCloseTo(0)
  const edge = landscapeMix(outdoors, project(toWorld(outdoors, 'ferry', { x: -18.75, y: 13 }))).weights
  expect(Object.values(edge).reduce((n, w) => n + w, 0)).toBeCloseTo(1)
})

test('荒原西岸越靠鹽風灘鹽漬越重，東塊不受影響', () => {
  const outdoors = withOverland(world)
  const salt = (mapId: string, from: number, to: number) => {
    let sum = 0, n = 0
    for (let x = from; x < to; x++) {
      for (let y = 22; y < 40; y++, n++) sum += landscapeMix(outdoors, project(toWorld(outdoors, mapId, { x, y }))).weights.shoal ?? 0
    }
    return sum / n
  }
  expect(salt('wastes-west', 8, 18)).toBeGreaterThan(salt('wastes-west', 26, 36) + .2)
  expect(salt('wastes', 10, 30)).toBe(0)
})
