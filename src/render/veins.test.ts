import { expect, test } from 'vitest'
import { world } from '../data/world'
import { planVeins } from './veins'

test('地庫祭壇獨占六格基座，兩側礦脈分開，中央留一格通道', () => {
  const veins = planVeins(world.maps.vault, 'vault')
  const altars = veins.filter(v => v.altar)
  expect(altars).toHaveLength(1)
  expect(altars[0].center).toEqual({ x: 29, y: 26.5 })
  expect(altars[0].tiles).toHaveLength(6)
  const middle = veins.filter(v => v.tiles.some(p => p.x === 18 && p.y >= 15 && p.y <= 19))
  expect(middle.map(v => v.center)).toEqual([{ x: 18.5, y: 15.5 }, { x: 18.5, y: 18.5 }])
  expect(middle.flatMap(v => v.tiles).some(p => p.y === 17)).toBe(false)
})

test('地城、封印地庫與聖殿的礦床涵蓋每個不可走的餘燼脈格，邊緣不併入走道', () => {
  for (const id of ['dungeon', 'vault', 'mine', 'shaft', 'core', 'temple']) {
    const map = world.maps[id]
    const veins = planVeins(map, id)
    const expected = map.terrain.flatMap((row, y) => row.flatMap((t, x) => t === 'vein' ? [y * map.width + x] : []))
    const occupied = veins.flatMap(v => v.tiles.map(p => p.y * map.width + p.x))
    expect(occupied.sort((a, b) => a - b), id).toEqual(expected)
    expect(veins.length).toBeLessThan(expected.length)
    expect(veins.filter(v => v.altar)).toHaveLength(id === 'vault' ? 1 : 0)
  }
})
