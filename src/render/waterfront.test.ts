import { expect, test } from 'vitest'
import { terrainAt } from '../core/map'
import { physicalMap, toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { staticGround } from './landscape-layout'
import { project } from './iso'
import { paintWaterfront, isPier, landingSides, moored, waterAccent } from './waterfront'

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
  let boats = 0, points = 0
  for (const id of ['ferry', 'highlands', 'marsh', 'field', 'town']) {
    // 高地重畫前不併入連續戶外，要查它自己那張實體圖。
    const map = physicalMap(outdoors, id)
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

test('引燈港的船停在登船口外的水面，不壓住出口', () => {
  const map = world.maps.port
  const berth = { x: 7, y: 22 }
  expect(moored('port', berth)).toBe(true)
  expect(terrainAt(map, berth)).toBe('water')
  expect(waterAccent(map, 'port', berth, berth)).toBeUndefined()
})

function woodAt(id: string) {
  const map = world.maps[id]
  const wood = {} as HTMLImageElement
  const planks: { x: number, y: number }[] = []
  let pos = { x: 0, y: 0 }
  const noop = () => {}
  const ctx = {
    save: noop, restore: noop, transform: noop, rotate: noop,
    translate: (x: number, y: number) => { pos = { x, y } },
    drawImage: (image: HTMLImageElement) => { if (image === wood) planks.push(pos) },
  } as unknown as CanvasRenderingContext2D
  paintWaterfront(ctx, map, staticGround(map, id), key => key === 'terrain/pier-oak' ? wood : {} as HTMLImageElement)
  return planks
}

test('船塢直橋十格木板直通兩個岔口，外舷保留原本的主路', () => {
  const planks = woodAt('dock')
  expect(planks).toHaveLength(10)
  for (let y = 9; y < 19; y++) expect(planks).toContainEqual(project({ x: 11, y }))
})

test('潮橋木板由岔口沿另一岸連到匯合點，不鋪到鹽堤、水面或矮牆', () => {
  const planks = woodAt('shoal')
  expect(planks).toHaveLength(25)
  for (const y of [10, 24]) {
    for (let x = 12; x <= 17; x++) expect(planks).toContainEqual(project({ x, y }))
  }
  for (let y = 11; y < 24; y++) expect(planks).toContainEqual(project({ x: 17, y }))
})
