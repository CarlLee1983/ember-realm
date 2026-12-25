import { expect, test } from 'vitest'
import { world } from '../data/world'
import { isWalkable, parseMap, terrainAt } from '../core/map'
import { caveZone } from './cave-zone'
import { dungeonFloor, dungeonWalls } from './dungeon-terrain'
import { floorTheme } from './floors'
import { project } from './iso'

for (const id of ['crypt', 'vault', 'mine', 'shaft', 'core']) {
  test(id + ' 的牆體只落在實牆或外緣，壁燈面向走道，保留入口與深坑', () => {
    const map = world.maps[id]
    const walls = dungeonWalls(map, id)
    const keys = new Set(walls.map(({x,y}) => x + ',' + y))
    // 混用樓層的洞窟那一區由岩壁圖塊畫，不立石牆。
    const inCave = caveZone(map, id)
    expect(keys.size).toBe(walls.length)
    for (const [y,row] of map.terrain.entries()) for (const [x,kind] of row.entries()) {
      expect(keys.has(x + ',' + y)).toBe(kind === 'building' && !inCave(x, y))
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
  const walls = dungeonWalls(world.maps.crypt!, 'crypt')
  const at = (x: number, y: number) => walls.find(w => w.x === x && w.y === y)!
  expect(dungeonWalls(world.maps.vault!, 'vault').find(w => w.x === 0 && w.y === 0)!.height).toBeGreaterThan(at(27, 6).height)
  // 混用樓層最外圈不朝走道的牆不加高：那片立面後面接不到東西（見 `brick-edge.test.ts`）。
  expect(at(0, 0).height).toBe(at(27, 6).height)
  expect(at(27, 6).pier).toBe(true)
  expect(at(26, 6).pier).toBe(false)
  expect(at(50, 7).pier).toBe(false)
})

test.each(['crypt', 'vault', 'mine'])('%s 只畫一塊時略過範圍外的東西，畫出來的與整張畫時相同', id => {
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

test('傳送門前方牆會切低並拿掉壁燈，從遠處就能看見門框和落腳點', () => {
  const sample = parseMap([
    '######',
    '#,,,,#',
    '#,,,,#',
    '#,,,,#',
    '#,,,,#',
    '######',
  ], { x: 1, y: 1 }, [], { name: '樣本', portals: [{ at: { x: 1, y: 1 }, to: 'core', arrival: { x: 1, y: 1 } }] })
  const withPillar = { ...sample, terrain: sample.terrain.map((row, y) => row.map((t, x) => (x === 2 && y === 2) || (x === 3 && y === 3) ? 'building' as const : t)) }
  const exit = withPillar.portals[0]!.at
  const front = dungeonWalls(withPillar, 'shaft').filter(w => w.x > exit.x && w.y > exit.y && w.x - exit.x === w.y - exit.y)
  expect(front.length).toBeGreaterThan(0)
  for (const wall of front) {
    expect(wall.height + 16).toBeLessThanOrEqual((wall.x - exit.x) * 32)
    expect(wall.torch).toBeUndefined()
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

for (const id of ['crypt', 'vault', 'mine', 'shaft', 'core'] as const) {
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
