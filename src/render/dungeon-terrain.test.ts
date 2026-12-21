import { expect, test } from 'vitest'
import { world } from '../data/world'
import { isWalkable, terrainAt } from '../core/map'
import { dungeonWalls } from './dungeon-terrain'

for (const id of ['dungeon', 'crypt', 'vault', 'mine', 'shaft', 'core']) {
  test(id + ' 的牆體只落在實牆或外緣，壁燈面向走道，保留入口與深坑', () => {
    const map = world.maps[id]
    const walls = dungeonWalls(map, id)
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
  const walls = dungeonWalls(world.maps.dungeon, 'dungeon')
  const at = (x: number, y: number) => walls.find(w => w.x === x && w.y === y)!
  expect(at(11, -1).height).toBeGreaterThan(at(8, 7).height)
  expect(at(8, 7).pier).toBe(true)
  expect(at(7, 7).pier).toBe(false)
  expect(at(10, 10).pier).toBe(false)
})

test('主廳狹口以成對守衛像界定通道，南廳鍛造台不混入壁燈與高牆', () => {
  const walls = dungeonWalls(world.maps.dungeon, 'dungeon')
  const at = (x: number, y: number) => walls.find(w => w.x === x && w.y === y)
  for (const x of [10, 13]) expect(at(x, 10)?.prop).toBe('statue')
  for (const x of [11, 12]) expect(at(x, 10)).toBeUndefined()
  for (const x of [6, 17]) expect(at(x, 26)?.prop).toBe('anvil')
  for (const x of [8, 15]) expect(at(x, 26)?.prop).toBe('watch-fire')
  for (const wall of walls.filter(w => w.prop)) {
    expect(terrainAt(world.maps.dungeon, wall)).toBe('building')
    expect(wall.torch).toBeUndefined()
    expect(wall.height).toBeLessThan(at(7, 7)!.height)
  }
})

test('地城、墓廊、礦坑與深井的前景牆避開傳送門，從遠處就能看見門框和落腳點', () => {
  for (const [id, target] of [['dungeon', 'crypt'], ['crypt', 'vault'], ['mine', 'shaft'], ['shaft', 'core']] as const) {
    const map = world.maps[id]
    const exit = map.portals.find(p => p.to === target)!.at
    const front = dungeonWalls(map, id).filter(w => w.x > exit.x && w.y > exit.y &&
      w.x - exit.x === w.y - exit.y)
    expect(front.length).toBeGreaterThan(0)
    for (const wall of front) {
      expect(wall.height + 16).toBeLessThanOrEqual((wall.x - exit.x) * 32)
      expect(wall.torch).toBeUndefined()
    }
  }
})

for (const id of ['temple']) {
  test(id + ' 的隔牆連成整段，每個通道兩側各有一盞燈，獨立陳設不接牆', () => {
    const map = world.maps[id]
    const walls = dungeonWalls(map, id)
    const partitions = [13, 27, 41]
    const expected = partitions.flatMap(y => map.terrain[y].flatMap((t, x) => t === 'ruin' ? [{ x, y }] : []))
    expect(walls.map(({ x, y }) => ({ x, y }))).toEqual(expected)
    const lights = walls.filter(w => w.prop === 'lamp' || w.prop === 'watch-fire')
    const posts = [[7, 13], [14, 13], [5, 27], [10, 27], [14, 27], [17, 27], [8, 41], [11, 41], [13, 41], [18, 41]]
    expect(lights.map(w => [w.x, w.y])).toEqual(posts)
    for (const w of lights) {
      expect(w.prop).toBe('watch-fire')
      expect([-1, 1].some(dx => isWalkable(map, { x: w.x + dx, y: w.y }))).toBe(true)
    }
  })
}

for (const id of ['dungeon', 'crypt', 'vault', 'mine', 'shaft', 'core'] as const) {
  test(id + ' 的牆面帶樓層主題、四向鄰接遮罩，且鐵窗或壁龕只落在一般實牆上', () => {
    const walls = dungeonWalls(world.maps[id], id)
    expect(walls.every(w => w.floorId === id)).toBe(true)
    expect(walls.every(w => Number.isInteger(w.mask) && w.mask >= 0 && w.mask <= 15)).toBe(true)
    const alcoves = walls.filter(w => w.alcove)
    expect(alcoves.length).toBeGreaterThan(0)
    for (const wall of alcoves) {
      expect(wall.alcove).toBe(id === 'dungeon' || id === 'mine' ? 'grate' : 'niche')
      expect(wall.pier).toBe(false)
      expect(wall.plinth).toBeFalsy()
      expect(wall.torch).toBeUndefined()
      expect(wall.pilaster).toBeFalsy()
      expect(wall.height).toBeGreaterThanOrEqual(56)
    }
  })
}
