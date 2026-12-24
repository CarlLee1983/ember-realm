import { expect, test } from 'vitest'
import { world } from '../data/world'
import { isWalkable, terrainAt } from '../core/map'
import { dungeonFloor, dungeonWalls } from './dungeon-terrain'
import { floorTheme } from './floors'
import { project } from './iso'

for (const id of ['dungeon', 'foundry', 'crypt', 'vault', 'mine', 'shaft', 'core']) {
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

test('地城 1F 東蓄水池一帶的積水窪不畫到廢爐鍛坊', () => {
  const pools = (id: string) => {
    const colours: string[] = []
    const paint = { addColorStop: (_: number, colour: string) => colours.push(colour) }
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get: (target, key) => key in target ? target[key] : String(key).startsWith('create') ? () => paint : () => {},
    }) as unknown as CanvasRenderingContext2D
    dungeonFloor(ctx, world.maps[id]!, id, [])
    return colours.filter(colour => colour === '#0f272ec8').length
  }
  expect(pools('dungeon')).toBeGreaterThan(0)
  expect(pools('foundry')).toBe(0)
})

test.each(['dungeon', 'foundry', 'crypt'])('%s 只畫一塊時略過範圍外的東西，畫出來的與整張畫時相同', id => {
  const map = world.maps[id]!
  const record = (view?: { left: number; top: number; right: number; bottom: number }) => {
    const calls: string[] = []
    const paint = { addColorStop: () => {} }
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get: (target, key) => key in target ? target[key] : (...args: unknown[]) => {
        calls.push(String(key) + JSON.stringify(args))
        return paint
      },
      set: (target, key, value) => {
        if (key === 'fillStyle' && typeof value === 'string') calls.push(value)
        target[key] = value
        return true
      },
    }) as unknown as CanvasRenderingContext2D
    dungeonFloor(ctx, map, id, dungeonWalls(map, id), {}, view)
    return calls
  }
  const whole = record()
  expect(record({ left: -1e6, top: -1e6, right: 1e6, bottom: 1e6 })).toEqual(whole)
  const part = record({ left: -200, top: 300, right: 300, bottom: 700 })
  expect(part.length).toBeLessThan(whole.length / 2)
  let at = 0
  const stray = part.find(call => {
    while (at < whole.length && whole[at] !== call) at++
    return at++ >= whole.length
  })
  expect(stray).toBeUndefined()
})

test.each([
  // 封印地庫：大鐘、神龕與首領房的祭壇。
  ['vault', '#b078ff58', [{ x: 61, y: 13 }, { x: 37, y: 34 }, { x: 8, y: 2 }]],
  // 沉鐘墓廊：下樓口大廳的大鐘與鑲嵌、上樓口前廳。
  ['crypt', '#58d4c85a', [{ x: 84, y: 77 }, { x: 81, y: 81 }, { x: 8, y: 8 }]],
] as const)('%s 的冷光放在認路物件上', (id, cool, spots) => {
  const lit: unknown[] = []
  let last: unknown
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key === 'translate' ? (x: number, y: number) => { last = { x, y } }
      : key in target ? target[key]
        : String(key).startsWith('create') ? () => ({ addColorStop: (_: number, colour: string) => { if (colour === cool) lit.push(last) } }) : () => {},
  }) as unknown as CanvasRenderingContext2D
  dungeonFloor(ctx, world.maps[id]!, id, [])
  expect(lit).toEqual(spots.map(project))
  for (const spot of spots) expect(terrainAt(world.maps[id]!, spot), JSON.stringify(spot)).not.toBe('building')
})

test('封印地庫直廊接首領房的兩側牆頂各立一根石柱示意石拱門', () => {
  const posts = dungeonWalls(world.maps.vault!, 'vault').filter(w => w.prop)
  expect(posts.map(w => [w.x, w.y, w.prop])).toEqual([[6, 16, 'pillar'], [11, 16, 'pillar']])
})

test('廢爐鍛坊沿用地城的石牆，不帶 1F 寫死座標的鍛造台與守衛像', () => {
  expect(dungeonWalls(world.maps.foundry, 'foundry').filter(w => w.prop || w.plinth)).toEqual([])
})

test('地城、墓廊、礦坑與深井的前景牆避開傳送門，從遠處就能看見門框和落腳點', () => {
  for (const [id, target] of [['dungeon', 'foundry'], ['foundry', 'crypt'], ['crypt', 'vault'], ['mine', 'shaft'], ['shaft', 'core']] as const) {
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

for (const id of ['dungeon', 'foundry', 'crypt', 'vault', 'mine', 'shaft', 'core'] as const) {
  test(id + ' 的牆面帶樓層主題、四向鄰接遮罩，且鐵窗或壁龕只落在一般實牆上', () => {
    const walls = dungeonWalls(world.maps[id], id)
    expect(walls.every(w => w.floorId === floorTheme(id))).toBe(true)
    expect(walls.every(w => Number.isInteger(w.mask) && w.mask >= 0 && w.mask <= 15)).toBe(true)
    const alcoves = walls.filter(w => w.alcove)
    expect(alcoves.length).toBeGreaterThan(0)
    for (const wall of alcoves) {
      expect(wall.alcove).toBe(floorTheme(id) === 'dungeon' || id === 'mine' ? 'grate' : 'niche')
      expect(wall.pier).toBe(false)
      expect(wall.plinth).toBeFalsy()
      expect(wall.torch).toBeUndefined()
      expect(wall.pilaster).toBeFalsy()
      expect(wall.height).toBeGreaterThanOrEqual(56)
    }
  })
}
