import { expect, test } from 'vitest'
import { terrainAt } from '../core/map'
import { physicalMap, toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { project } from './iso'
import { isPier, landingSides, moored, waterAccent } from './waterfront'

test('棧橋的交叉口連續鋪板，只有臨水側露出承梁和繫纜柱', () => {
  const map = world.maps.ferry
  const join = { x: 40, y: 11 }
  expect(isPier(map, join)).toBe(true)
  expect(landingSides(map, join)).toHaveLength(0)
  expect(landingSides(map, { x: 11, y: 14 })).toEqual([[-1, 0]])
  expect(landingSides(map, { x: 12, y: 14 })).toEqual([[1, 0]])
  expect(isPier(map, { x: 11, y: 7 })).toBe(false)
  expect(isPier(map, { x: 10, y: 14 })).toBe(false)
})

test('合圖後船隻仍在原地。水光只落在水上，避開木板與船身', () => {
  const outdoors = withOverland(world)
  const map = physicalMap(outdoors, 'ferry')
  let boats = 0, points = 0
  for (const id of ['ferry', 'highlands', 'marsh', 'field', 'town']) {
    for (const [y,row] of world.maps[id].terrain.entries()) {
      for (let x = 0; x < row.length; x++) {
        const local = { x, y }
        const tile = toWorld(outdoors, id, local)
        const point = waterAccent(map, id, tile, local)
        if (moored(id, local)) {
          expect(terrainAt(map, tile)).toBe('water')
          expect(point).toBeUndefined()
          boats++
        }
        if (point) {
          const center = project(tile)
          expect(terrainAt(map, tile)).toBe('water')
          expect(Math.abs(point.x - center.x) / 32 + Math.abs(point.y - center.y) / 16).toBeLessThan(.7)
          expect(waterAccent(map, id, tile, local)).toEqual(point)
          points++
        }
      }
    }
  }
  expect(boats).toBe(3)
  expect(points).toBeGreaterThan(10)
})
