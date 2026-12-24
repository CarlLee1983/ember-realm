import { expect, test } from 'vitest'
import { world } from '../data/world'
import { doorAt, leadsDown } from './portal-door'

const doors = (mapId: string, to: string) => {
  const portals = world.maps[mapId]!.portals
  return portals.filter(portal => portal.to === to).flatMap(portal => doorAt(portals, portal) ?? [])
}

test('廢爐鍛坊的 2×3 下樓口與兩格上樓口各只畫一座門，下樓口的門在靠牆那一列', () => {
  expect(doors('foundry', 'crypt')).toEqual([{ x: 6.5, y: 78 }])
  expect(doors('foundry', 'dungeon')).toEqual([{ x: 89.5, y: 20 }])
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
