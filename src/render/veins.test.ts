import { expect, test } from 'vitest'
import { world } from '../data/world'
import { planVeins } from './veins'

test('地庫祭壇獨占首領房北牆的六格基座', () => {
  const veins = planVeins(world.maps.vault, 'vault')
  const altars = veins.filter(v => v.altar)
  expect(altars).toHaveLength(1)
  // 祭壇嵌在首領房北牆、巨像背後。
  expect(altars[0].center).toEqual({ x: 8, y: .5 })
  expect(altars[0].tiles).toHaveLength(6)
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
