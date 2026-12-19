import { expect, test } from 'vitest'
import { isWalkable } from '../core/map'
import { world } from '../data/world'
import { hallCenters } from './hall-floor'

for (const id of ['dungeon', 'crypt', 'vault']) {
  test(id + ' 的大廳石環留在開闊地面，不跨牆或深坑', () => {
    const map = world.maps[id]
    const centers = hallCenters(map)
    expect(centers.length).toBeGreaterThan(0)
    for (const { x, y } of centers) {
      for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) {
        expect(isWalkable(map, { x: i, y: j })).toBe(true)
      }
    }
  })
}

test('地城主廳在狹口附近看得到石環', () => {
  expect(hallCenters(world.maps.dungeon).some(p => Math.hypot(p.x - 11, p.y - 10) <= 6)).toBe(true)
})
