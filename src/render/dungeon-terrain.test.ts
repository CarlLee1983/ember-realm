import { expect, test } from 'vitest'
import { world } from '../data/world'
import { isWalkable, terrainAt } from '../core/map'
import { dungeonWalls } from './dungeon-terrain'

for (const id of ['dungeon','crypt','vault']) {
  test(id + ' 的牆體只落在實牆或外緣，壁燈面向走道，保留入口與深坑', () => {
    const map = world.maps[id]
    const walls = dungeonWalls(map)
    const keys = new Set(walls.map(({x,y}) => x + ',' + y))
    expect(keys.size).toBe(walls.length)
    for (const [y,row] of map.terrain.entries()) for (const [x,kind] of row.entries()) {
      expect(keys.has(x + ',' + y)).toBe(kind === 'building')
    }
    expect(walls.some(w => w.torch)).toBe(true)
    for (const wall of walls) {
      expect([undefined,'building']).toContain(terrainAt(map,wall))
      if (wall.torch) {
        expect(isWalkable(map, wall.torch)).toBe(true)
        expect(isWalkable(map, { x: wall.torch.x + 1, y: wall.torch.y + 1 })).toBe(true)
      }
    }
  })
}

test('遠端外牆挑高，室內隔牆維持低矮，牆角加柱而直牆不加柱', () => {
  const walls = dungeonWalls(world.maps.dungeon)
  const at = (x: number, y: number) => walls.find(w => w.x === x && w.y === y)!
  expect(at(11, -1).height).toBeGreaterThan(at(8, 7).height)
  expect(at(8, 7).pier).toBe(true)
  expect(at(7, 7).pier).toBe(false)
  expect(at(10, 10).pier).toBe(true)
})
