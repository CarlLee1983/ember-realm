import { expect, it } from 'vitest'
import { huntWorld } from '../data/hunts'
import { inSafeZone, parseMap, portalAt } from './map'
import { physicalMap, toWorld, withOverland } from './overland'
import { Pathfinder } from './pathfinding'

const world = withOverland(huntWorld)
const map = physicalMap(world, 'town')
const at = (mapId: string, x: number, y: number) => toWorld(world, mapId, { x, y })

it('戶外只在明確指定時踏上副本門，傳統地圖仍可穿過', () => {
  const gate = at('field', 13, 53)
  const from = at('field', 13, 52)
  const beyond = at('field', 13, 54)
  expect(portalAt(map, gate)?.to).toBe('dungeon')
  const player = new Pathfinder(map, { avoidPortals: true })
  expect(player.findNearest(from, gate)).toEqual([gate])
  const route = player.findNearest(from, beyond)
  expect(route.some(tile => portalAt(map, tile))).toBe(false)
  expect(route.at(-1)).toEqual(beyond)
  const corridor = parseMap(['...'], { x: 0, y: 0 }, [], {
    portals: [{ at: { x: 1, y: 0 }, to: 'next', arrival: { x: 0, y: 0 } }],
  })
  expect(new Pathfinder(corridor).reaches(corridor.spawn, { x: 2, y: 0 })).toBe(true)
})

it('指定入口只連同去處與落腳點都相同的切換點，其餘照樣當牆', () => {
  const at = (x: number, to: string, arrival: number) => ({ at: { x, y: 0 }, to, arrival: { x: arrival, y: 0 } })
  const reach = (near: ReturnType<typeof at>) => {
    const corridor = parseMap(['...'], { x: 0, y: 0 }, [], { portals: [near, at(2, 'next', 0)] })
    return new Pathfinder(corridor, { avoidPortals: true }).findNearest(corridor.spawn, { x: 2, y: 0 }).at(-1)
  }
  expect(reach(at(1, 'next', 0))).toEqual({ x: 2, y: 0 })
  expect(reach(at(1, 'other', 0))).not.toEqual({ x: 2, y: 0 })
  expect(reach(at(1, 'next', 1))).not.toEqual({ x: 2, y: 0 })
})

it('跨越兩段新道路到峽谷，中途不經副本或 NPC', () => {
  const player = new Pathfinder(map, { avoidPortals: true })
  const far = physicalMap(world, 'canyon').spawn
  const path = player.findNearest(map.spawn, far)
  expect(player.reaches(map.spawn, far)).toBe(true)
  expect(path.at(-1)).toEqual(far)
  expect(path.some(tile => portalAt(map, tile))).toBe(false)
  for (const { at } of map.npcs) expect(player.reaches(map.spawn, at)).toBe(false)
  expect(player.findNearest(map.spawn, at('town', 22, 19)).at(-1)).toEqual(at('town', 22, 18))
  // 點在灰冠堡北面的斷崖上，走到最近的堡內格。
  expect(player.findNearest(map.spawn, at('keep', 46, -1)).at(-1)).toEqual(at('keep', 46, 1))
})

it('安全區隔開獵場，怪物只能走到本側道路末端', () => {
  // 灰沼山口讓怪物有一條不經任何據點的路，這支量的是安全區，所以把山口封住。
  const pass = toWorld(world, 'marsh', { x: 32, y: 1 })
  const terrain = map.terrain.map((row, y) => row.map((kind, x) => (x === pass.x && y === pass.y ? 'cliff' as const : kind)))
  const monster = new Pathfinder({ ...map, terrain }, { avoidSafeZone: true })
  const from = physicalMap(world, 'field').spawn
  const to = physicalMap(world, 'wastes').spawn
  expect(monster.reaches(from, to)).toBe(false)
  const path = monster.findNearest(from, to)
  expect(path.some(tile => inSafeZone(map, tile))).toBe(false)
  expect(path.at(-1)).toEqual(at('field', 35, 81))
})

it('孤島不可斜切；等距先選路程短的，再按列、欄決定', () => {
  const island = parseMap(['...#', '..#.', '...#'], { x: 0, y: 1 })
  const finder = new Pathfinder(island)
  expect(finder.reaches(island.spawn, { x: 3, y: 1 })).toBe(false)
  expect(finder.findNearest(island.spawn, { x: 3, y: 1 }).at(-1)).toEqual({ x: 2, y: 0 })
  expect(finder.findNearest(island.spawn, { x: 2, y: 1 })).toEqual([{ x: 1, y: 1 }])
  expect(finder.findNearest({ x: 2, y: 1 }, { x: 3, y: 1 })).toEqual([{ x: 3, y: 1 }])
  expect(finder.findNearest({ x: -1, y: 0 }, island.spawn)).toEqual([])
})
