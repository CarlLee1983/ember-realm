import { expect, test } from 'vitest'
import { terrainAt } from '../core/map'
import { physicalMap, toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { LandscapeLayout, staticGround, withCoast } from './landscape-layout'
import { span } from './landscape-stream'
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
    save: noop, restore: noop, transform: noop, rotate: noop, fillRect: noop,
    translate: (x: number, y: number) => { pos = { x, y } },
    drawImage: (image: HTMLImageElement) => { if (image === wood) planks.push(pos) },
  } as unknown as CanvasRenderingContext2D
  paintWaterfront(ctx, map, staticGround(map, id), key => key === 'terrain/pier-oak' ? wood : {} as HTMLImageElement)
  return planks
}

test('船塢西側一格寬的棧橋用三格木板伸到回燈塔入口', () => {
  const planks = woodAt('dock')
  // 0 是回燈塔入口再過去的水格，接向外海礁岩。
  for (const x of [0, 1, 2, 3]) expect(planks).toContainEqual(project({ x, y: 17 }))
  // 另有盡頭與南側臨水處的承梁。
  expect(planks).toHaveLength(8)
})

test('棧橋超出實體圖左緣的兩格也鋪板', () => {
  const outdoors = withOverland(world)
  const map = withCoast(outdoors, physicalMap(outdoors, 'dock'))
  const layout = new LandscapeLayout(outdoors, map)
  const planks: { x: number, y: number }[] = []
  const wood = {} as HTMLImageElement
  let pos = { x: 0, y: 0 }
  const noop = () => {}
  const ctx = {
    save: noop, restore: noop, transform: noop, rotate: noop, fillRect: noop,
    translate: (x: number, y: number) => { pos = { x, y } },
    drawImage: (image: HTMLImageElement) => { if (image === wood) planks.push(pos) },
  } as unknown as CanvasRenderingContext2D
  const at = project(toWorld(outdoors, 'dock', { x: -1, y: 17 }))
  const { ground } = layout.section({ x: Math.floor(at.x / span) * span, y: Math.floor(at.y / span) * span })
  paintWaterfront(ctx, map, ground, key => key === 'terrain/pier-oak' ? wood : {} as HTMLImageElement)
  for (const x of [-2, -1]) expect(planks).toContainEqual(project(toWorld(outdoors, 'dock', { x, y: 17 })))
})

test('引燈港東側突堤鋪木板，看得出是船夫的碼頭', () => {
  const boatman = world.maps.port.npcs.find(npc => npc.role === 'ferryman')!
  expect(woodAt('port')).toContainEqual(project(boatman.at))
  // 靠鏡頭那一排也是突堤。
  for (const x of [22, 23, 24, 25]) expect(woodAt('port')).toContainEqual(project({ x, y: 14 }))
  // 突堤以外的海面不鋪。
  for (const y of [10, 11, 12, 13]) expect(woodAt('port')).not.toContainEqual(project({ x: 26, y }))
})

