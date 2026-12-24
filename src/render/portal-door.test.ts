import { expect, test } from 'vitest'
import { world } from '../data/world'
import { dungeonWalls } from './dungeon-terrain'
import { depthOf } from './iso'
import { doorAt, doorDepth, leadsDown } from './portal-door'

const doors = (mapId: string, to: string) => {
  const portals = world.maps[mapId]!.portals
  return portals.filter(portal => portal.to === to).flatMap(portal => doorAt(portals, portal) ?? [])
}

test('廢爐鍛坊的 2×3 下樓口與兩格上樓口各只畫一座門，下樓口的門在靠牆那一列', () => {
  expect(doors('foundry', 'crypt')).toEqual([{ x: 6.5, y: 78 }])
  expect(doors('foundry', 'dungeon')).toEqual([{ x: 89.5, y: 20 }])
})

test.each([
  ['vault', 'crypt', 2, 2],
  ['foundry', 'dungeon', 2, 2],
  ['foundry', 'crypt', 2, 2],
  ['dungeon', 'field', 2, 2],
  ['crypt', 'vault', 2, 2],
  ['crypt', 'foundry', 2, 2],
  // 單格下樓口開在房間裡，正北是地板。
  ['dungeon', 'foundry', 1, 0],
])('%s 往 %s 的樓梯蓋過門北側的牆，仍在門前一格的角色後面', (mapId, to, width, northWalls) => {
  const map = world.maps[mapId]!
  const portal = map.portals.find(each => each.to === to && doorAt(map.portals, each))!
  const door = doorAt(map.portals, portal)!
  const cells = map.portals.filter(each => each.to === to && each.at.y === door.y).map(each => each.at)
  const north = dungeonWalls(map, mapId).filter(wall => cells.some(({ x, y }) => wall.x === x && wall.y === y - 1))
  const depth = doorDepth(portal, door, true)

  expect(cells).toHaveLength(width)
  expect(north).toHaveLength(northWalls)
  for (const wall of north) expect(depth).toBeGreaterThan(depthOf(wall))
  for (const { x, y } of cells) expect(depth).toBeLessThan(depthOf({ x, y: y + 1 }))
  if (width === 1) expect(depth).toBe(depthOf(portal.at) - .25)
})

test('不是樓梯的城門與野外入口維持原本的深度', () => {
  const portals = world.maps.town!.portals
  const portal = portals.find(each => each.to === 'field' && doorAt(portals, each))!
  expect(doorDepth(portal, doorAt(portals, portal)!, false)).toBe(depthOf(portal.at) - .25)
})

test('上下相鄰但不是下樓口的切換點照舊各畫一座', () => {
  const portal = { to: 'next', arrival: { x: 0, y: 0 } }
  const column = [{ ...portal, at: { x: 0, y: 0 } }, { ...portal, at: { x: 0, y: 1 } }]
  expect(column.map(each => doorAt(column, each))).toEqual([{ x: 0, y: 0 }, { x: 0, y: 1 }])
})

test('下樓梯照資料上的下樓口，礦坑支線的兩處下行路口外觀不變', () => {
  const down = Object.entries(world.maps).flatMap(([id, map]) => map.portals.filter(portal => leadsDown(id, portal)).map(portal => id + '>' + portal.to))
  expect([...new Set(down)].sort()).toEqual(['crypt>vault', 'dungeon>foundry', 'foundry>crypt', 'mine>shaft', 'shaft>core'])
})
