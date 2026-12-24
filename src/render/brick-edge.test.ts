import { describe, expect, test } from 'vitest'
import { isWalkable } from '../core/map'
import { world } from '../data/world'
import { brickBacking } from './brick-edge'
import { caveZone } from './cave-zone'
import { dungeonWalls } from './dungeon-terrain'

const map = world.maps.crypt!
const inCave = caveZone(map, 'crypt')
const walls = dungeonWalls(map, 'crypt')
const at = new Map(walls.map(wall => [wall.x + ',' + wall.y, wall]))
const walkable = (x: number, y: number): boolean => isWalkable(map, { x, y })
const drawn = (faces = 3, side: number) => (faces & side) !== 0

describe('石磚區和洞窟交界', () => {
  test('貼著可走格的那一面照畫', () => {
    const missing = walls.filter(wall => (walkable(wall.x, wall.y + 1) && !drawn(wall.faces, 1)) || (walkable(wall.x + 1, wall.y) && !drawn(wall.faces, 2)))
    expect(missing).toEqual([])
  })

  test('地圖四邊外側的牆只朝可走格立面，不朝可走格的不加高', () => {
    const rim = walls.filter(wall => wall.x <= 0 || wall.y <= 0 || wall.x >= map.width - 1 || wall.y >= map.height - 1)
    const facade = rim.filter(wall => (drawn(wall.faces, 1) && !walkable(wall.x, wall.y + 1)) || (drawn(wall.faces, 2) && !walkable(wall.x + 1, wall.y)))
    // 沒有立面卻比裡面的牆高，牆頂就懸空露出底下。
    const floating = rim.filter(wall => !walkable(wall.x, wall.y + 1) && !walkable(wall.x + 1, wall.y) && wall.height > 56)
    expect(rim.length).toBeGreaterThan(0)
    expect({ facade, floating }).toEqual({ facade: [], floating: [] })
  })

  test('朝洞窟實心格的那一面不畫', () => {
    const facade = walls.filter(wall => [[wall.x, wall.y + 1, 1], [wall.x + 1, wall.y, 2]]
      .some(([x, y, side]) => inCave(x!, y!) && !walkable(x!, y!) && drawn(wall.faces, side!)))
    expect(facade).toEqual([])
  })

  test('只有遠離可走格的牆頂淡出，貼著洞窟實心格的格角全透明，相鄰牆頂的共用格角同值', () => {
    const faded = walls.filter(wall => wall.fade)
    expect(faded.length).toBeGreaterThan(0)
    expect(faded.filter(wall => wall.edges)).toEqual([])
    for (const { x, y, fade } of faded) {
      const [top, right, bottom, left] = fade!
      for (const [dx, dy, alpha] of [[-.5, -.5, top], [.5, -.5, right], [.5, .5, bottom], [-.5, .5, left]] as const) {
        const around = [-.5, .5].flatMap(i => [-.5, .5].map(j => [x + dx! + i, y + dy! + j] as const))
        const nearFloor = around.some(([i, j]) => walkable(i + 1, j) || walkable(i, j + 1) || [0, 1, 2].some(step => walkable(i - step, j - step)))
        if (!nearFloor && around.some(([i, j]) => inCave(i, j))) expect([x, y, dx, dy, alpha]).toEqual([x, y, dx, dy, 0])
      }
      const east = at.get((x + 1) + ',' + y)
      if (east) expect([x, y, ...(east.fade ?? [1, 1, 1, 1]).filter((_, i) => i === 0 || i === 3)]).toEqual([x, y, right, bottom])
      const south = at.get(x + ',' + (y + 1))
      if (south) expect([x, y, ...(south.fade ?? [1, 1, 1, 1]).slice(0, 2)]).toEqual([x, y, left, bottom])
    }
  })

  test('淡掉的牆頂透出去的地面是暗岩或洞窟，不是磚道或石磚地板', () => {
    const bare = walls.filter(wall => wall.fade).flatMap(({ x, y }) => [1, 2].flatMap(step => {
      const behind = [x - step, y - step] as const
      return !walkable(...behind) && (inCave(...behind) || brickBacking(map, inCave, ...behind)) ? [] : [behind]
    }))
    expect(bare).toEqual([])
  })

  test('整層石磚的樓層照舊兩面都畫', () => {
    expect(dungeonWalls(world.maps.vault!, 'vault').filter(wall => wall.faces !== undefined || wall.fade)).toEqual([])
  })
})
