import { expect, test } from 'vitest'
import { world } from '../data/world'
import { dungeonWalls } from './dungeon-terrain'
import { depthOf } from './iso'
import { doorAt, doorDepth, leadsDown } from './portal-door'
import { stairwellOf, stairwells } from './stairwell'

const doors = (mapId: string, to: string) => {
  const portals = world.maps[mapId]!.portals
  return portals.filter(portal => portal.to === to).flatMap(portal => doorAt(portals, portal) ?? [])
}

// 嵌牆樓口以外還在畫樓梯貼圖的地方：1F 往野外的兩格南口。
const stairs = ([
  ['dungeon', 'field'],
] as const).map(([mapId, to]) => {
  const map = world.maps[mapId]!
  // 1F 通野外的有南北兩口，北口是嵌牆樓口。
  const sites = stairwells(map, mapId)
  const plain = map.portals.filter(each => each.to === to && !stairwellOf(sites, each))
  const portal = plain.find(each => doorAt(map.portals, each))!
  const cells = plain.map(each => each.at)
  return { mapId, to, map, portal, door: doorAt(map.portals, portal)!, cells }
})

test('樓梯案例為兩格寬，不是嵌牆樓口', () => {
  expect([...new Set(stairs.map(each => each.cells.length))].sort()).toEqual([2])
  for (const { map, mapId, portal } of stairs) expect(stairwellOf(stairwells(map, mapId), portal)).toBeUndefined()
})

test.each(stairs)('$mapId 往 $to 的樓梯蓋過門北側的牆，仍在門前一格的角色後面', ({ mapId, map, portal, door, cells }) => {
  const north = dungeonWalls(map, mapId).filter(wall => cells.some(({ x, y }) => wall.x === x && wall.y === y - 1))
  const depth = doorDepth(portal, door, true)

  for (const wall of north) expect(depth).toBeGreaterThan(depthOf(wall))
  for (const { x, y } of cells) expect(depth).toBeLessThan(depthOf({ x, y: y + 1 }))
  if (cells.length === 1) expect(depth).toBe(depthOf(portal.at) - .25)
})

test('不是樓梯的城門與野外入口維持原本的深度', () => {
  const portals = world.maps.town!.portals
  const portal = portals.find(each => each.to === 'field' && doorAt(portals, each))!
  expect(doorDepth(portal, doorAt(portals, portal)!, false)).toBe(depthOf(portal.at) - .25)
})

test('上下相鄰的切換點各畫一座', () => {
  const portal = { to: 'next', arrival: { x: 0, y: 0 } }
  const column = [{ ...portal, at: { x: 0, y: 0 } }, { ...portal, at: { x: 0, y: 1 } }]
  expect(column.map(each => doorAt(column, each))).toEqual([{ x: 0, y: 0 }, { x: 0, y: 1 }])
})

test('下樓梯照資料上的下樓口，礦坑支線的兩處下行路口外觀不變（回燈塔實際繪製方向由 stairwell.ts portalLeadsDown 依 stairsDirection 決定）', () => {
  const down = Object.entries(world.maps).flatMap(([id, map]) => map.portals.filter(portal => leadsDown(id, portal)).map(portal => id + '>' + portal.to))
  expect([...new Set(down)].sort()).toEqual(['crypt>vault', 'dungeon>foundry', 'foundry>crypt', 'mine>shaft', 'sanctum>altar', 'shaft>core', 'sluice>cistern', 'temple>sanctum', 'tower-2f>tower-3f', 'tower-3f>tower-4f', 'tower-4f>tower-5f', 'tower-5f>tower-6f', 'tower-6f>tower-top', 'tower>tower-2f'])
})
