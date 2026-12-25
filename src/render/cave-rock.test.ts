import { beforeAll, describe, expect, test } from 'vitest'
import { isWalkable } from '../core/map'
import { caveFloors, type CaveId } from '../data/caves'
import { world } from '../data/world'
import { caveRock, deepScale, deepTexel, isoMatrix, rockDepth, rockRows, type RockPixel } from './cave-rock'
import { caveZone } from './cave-zone'
import { depthOf, project } from './iso'
import { doorAt, doorDepth } from './portal-door'
import { stairwells } from './stairwell'

const caves = Object.keys(caveFloors) as CaveId[]

const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

/** 站在格心的角色身上的取樣點（相對腳點的像素）：腳下的圈到頭頂。 */
const body = range(-56, 4, 4).flatMap(dy => [-12, -6, 0, 6, 12].map(dx => ({ dx, dy })))

describe.each(caves)('%s 逐格掃過', id => {
  const map = world.maps[id]!
  let cells: readonly { x: number; y: number; seen: readonly (RockPixel | undefined)[] }[]

  beforeAll(() => {
    const rock = caveRock(map, id)
    cells = Array.from({ length: map.width * map.height }, (_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }))
      .filter(cell => isWalkable(map, cell))
      .map(cell => {
        const feet = project(cell)
        return { ...cell, seen: body.map(({ dx, dy }) => rock.pixel(feet.x + dx, feet.y + dy)) }
      })
  }, 60_000)

  const over = (pixel: RockPixel, depth: number) => pixel.standing && rockDepth(pixel.row) > depth

  test('背後的岩石一律在角色後面', () => {
    const cut = cells.filter(cell => {
      const depth = depthOf(cell)
      return cell.seen.filter(p => p && over(p, depth) && p.x + p.y < depth).length > body.length * .15
    }).map(({ x, y }) => [x, y])
    expect(cut).toEqual([])
  })

  test('前方岩體蓋住的部分整段蓋住，腳與紅圈不露在岩頂上', () => {
    const leaked = cells.filter(cell => {
      const depth = depthOf(cell)
      return cell.seen.some(p => p && p.x + p.y > depth + .5 && p.z > 4 && !over(p, depth))
    }).map(({ x, y }) => [x, y])
    expect(leaked).toEqual([])
  })
})

test('只有畫面上地面是洞窟的岩石才墊暗岩色；壓到石磚地面上的不墊', () => {
  const map = world.maps.crypt!
  const rock = caveRock(map, 'crypt')
  const inCave = caveZone(map, 'crypt')
  // 北側門框靠鏡頭那根柱子一帶：洞窟的岩石往畫面上方蓋到石磚地面。
  const seen = range(68, 76, .25).flatMap(x => range(11, 16, .25).flatMap(y => {
    const at = project({ x, y })
    const p = rock.pixel(at.x, at.y)
    return p ? [[p.backed, inCave(Math.round(x), Math.round(y))] as const] : []
  }))
  expect(seen.filter(([backed, ground]) => backed !== ground)).toEqual([])
  expect(seen.some(([backed]) => !backed)).toBe(true)
  expect(seen.some(([backed]) => backed)).toBe(true)
})

test('墊實切片和暗岩背景取同一個貼圖像素', () => {
  const [a, b, c, d, e, f] = isoMatrix
  for (const [sx, sy] of [[0, 0], [-640, 820], [1234, 17]] as const) {
    const { u, v } = deepTexel(sx, sy)
    expect((a * u + c * v) * deepScale + e).toBeCloseTo(sx)
    expect((b * u + d * v) * deepScale + f).toBeCloseTo(sy)
  }
})

// 樓口背後的直牆剛好切在半格上：取樣點落在交界兩側要算同一列，不然切片一點一點交錯地蓋到門洞上。
test('岩石在半格交界上歸給背後的實心格', () => {
  const rowOf = rockRows(world.maps.dungeon!)
  expect(rowOf(81, 45.5)).toBe(rowOf(81, 45.499))
})

test.each(caves)('%s 樓口背後的直牆畫在門洞後面，不切掉嵌在牆上的石階', id => {
  const map = world.maps[id]!
  const rock = caveRock(map, id)
  const inCave = caveZone(map, id)
  for (const { at } of stairwells(map, id).filter(site => inCave(site.at.x, site.at.y))) {
    // 門洞的切片畫在牆格那一列再往前 .1（見 `stairwell.ts`）。
    const above = range(-.4, 1.4, .1).flatMap(dx => range(2, 60, 4).flatMap(z => {
      const face = project({ x: at.x + dx, y: at.y - .5 })
      const p = rock.pixel(face.x, face.y - z)
      // 只看直牆本身；射線先碰到兩側往前凸的岩石，蓋住石階是應該的。
      if (!p || p.y > at.y - .48 || p.x < at.x - .5 || p.x > at.x + 1.5) return []
      return rockDepth(p.row) > depthOf({ x: Math.round(p.x), y: at.y - 1 }) + .1 ? [[p.x, p.y, z, p.row]] : []
    }))
    expect(above).toEqual([])
  }
}, 60_000)

// 切片淡出處墊的是暗岩色；地上鋪的若不是整片暗岩，兩者會接出方塊狀的色差。
test.each(caves)('%s 墊實切片底下整片鋪暗岩', id => {
  const map = world.maps[id]!
  const rock = caveRock(map, id)
  const patchy = range(0, map.width * map.height - 1, 11).flatMap(i => {
    const cell = { x: i % map.width, y: Math.floor(i / map.width) }
    if (!isWalkable(map, cell)) return []
    const feet = project(cell)
    return body.filter(({ dx, dy }) => rock.pixel(feet.x + dx, feet.y + dy)?.standing && rock.shade(feet.x + dx, feet.y + dy) !== 1)
  })
  expect(patchy).toEqual([])
}, 60_000)

describe('地城 1F 南口', () => {
  const map = world.maps.dungeon!
  const portal = map.portals.find(p => p.to === 'field' && p.at.y === map.height - 1)!
  const door = doorAt(map.portals, portal)!
  const at = project(door), depth = doorDepth(portal, door, true)
  let rock: ReturnType<typeof caveRock>

  beforeAll(() => { rock = caveRock(map, 'dungeon') }, 60_000)

  test('拱門與門柱前面沒有岩石橫切', () => {
    // 拱門圖 92 見方、原點在高度八成處（`map-layer.ts` 的樓梯圖）。
    const crossed = range(-74, 18, 2).flatMap(dy => range(-46, 46, 2).filter(dx => {
      const p = rock.pixel(at.x + dx, at.y + dy)
      return !!p && p.standing && rockDepth(p.row) > depth
    }).map(dx => [dx, dy]))
    expect(crossed).toEqual([])
  })

  test('南緣外沒有岩石，走道兩側的牆不會一路伸出去', () => {
    const beyond = range(-40, 200, 4).flatMap(dy => range(-360, 120, 8).flatMap(dx => {
      const p = rock.pixel(at.x + dx, at.y + dy)
      return p && p.y > map.height + .25 ? [[dx, dy]] : []
    }))
    expect(beyond).toEqual([])
  })

  test('牆收掉的地方鋪暗岩，南緣不會露出一長條地面', () => {
    for (const dx of [-6, -4, -3, 3, 4, 6]) {
      for (const y of [map.height - 1, map.height - .5, map.height]) {
        const p = project({ x: door.x + dx, y })
        expect([dx, y, rock.pixel(p.x, p.y) ? 1 : rock.shade(p.x, p.y)]).toEqual([dx, y, 1])
      }
    }
  })

  test('門前地面柔和地沒入暗岩，沒有一刀切', () => {
    const edge = project({ x: door.x, y: map.height - .5 })
    expect(rock.shade(edge.x, edge.y)).toBeGreaterThan(.2)
    expect(rock.shade(edge.x, edge.y)).toBeLessThan(.8)
    // 再往左是走道旁的牆腳，本來就有稜線；岩石蓋住的點看到的是岩石，不比地面。
    for (const dx of range(-16, 32, 8)) {
      const line = range(-16, 64, 4).map(dy => rock.pixel(at.x + dx, at.y + dy) ? undefined : rock.shade(at.x + dx, at.y + dy))
      const steps = line.slice(1).flatMap((v, i) => v === undefined || line[i] === undefined ? [] : [Math.abs(v - line[i]!)])
      expect(Math.max(...steps)).toBeLessThan(.35)
      expect(line.at(-1)).toBe(1)
    }
  })

  test('出口外面是暗的，看不出走不到的走道', () => {
    for (const dy of [1, 1.25, 1.5, 3, 6]) {
      for (const dx of range(-1.5, 1.5, .25)) {
        const outside = project({ x: door.x + dx, y: map.height - .5 + dy })
        expect(rock.shade(outside.x, outside.y)).toBe(1)
      }
    }
  })
})
