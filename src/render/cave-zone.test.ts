import { describe, expect, test } from 'vitest'
import { isWalkable, parseMap } from '../core/map'
import { caveFloor } from '../data/caves'
import { world } from '../data/world'
import { caveZone, gateCells, gatePosts } from './cave-zone'
import { stairwells } from './stairwell'

const map = world.maps.crypt!
const gates = caveFloor('crypt').gates!
const inCave = caveZone(map, 'crypt')

/** 從出生點走得到的格子（八方向），blocked 的格子不能踏上去。 */
function reach(blocked: readonly string[]) {
  const seen = new Set([map.spawn.x + ',' + map.spawn.y]), queue = [map.spawn]
  for (const { x, y } of queue) {
    for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) {
      const key = i + ',' + j
      if (seen.has(key) || blocked.includes(key) || !isWalkable(map, { x: i, y: j })) continue
      seen.add(key)
      queue.push({ x: i, y: j })
    }
  }
  return seen
}
const keys = (index: number) => gateCells(map, gates[index]!).map(({ x, y }) => x + ',' + y)
const down = map.portals.find(portal => portal.stairsDown)!.at

describe('沉鐘墓廊的石磚與洞窟分區', () => {
  test('石門框跨住整條走道：北側列 8 到 11，西側行 7 到 10', () => {
    expect([keys(0), keys(1)]).toEqual([['69,8', '69,9', '69,10', '69,11'], ['7,63', '8,63', '9,63', '10,63']])
  })

  test('兩處都封住前後段才不相通，只封一處仍走得到下樓口', () => {
    const downKey = down.x + ',' + down.y
    expect(reach([...keys(0), ...keys(1)]).has(downKey)).toBe(false)
    expect(reach(keys(0)).has(downKey)).toBe(true)
    expect(reach(keys(1)).has(downKey)).toBe(true)
  })

  test('可走格：封住門框後走得到的和門框本身是石磚，其餘是洞窟', () => {
    const front = reach([...keys(0), ...keys(1)])
    const stone = new Set([...front, ...keys(0), ...keys(1)])
    const wrong = [...reach([])].filter(key => {
      const [x, y] = key.split(',').map(Number) as [number, number]
      return inCave(x, y) === stone.has(key)
    })
    expect(wrong).toEqual([])
  })

  test('上樓口在石磚區、下樓口在洞窟區；前段怪在石磚、後段怪在洞窟', () => {
    expect(stairwells(map, 'crypt').map(({ kind, at }) => [kind, inCave(at.x, at.y)]).sort()).toEqual([['down', true], ['up', false]])
    const wrong = map.monsterSpawns.filter(({ kind, at }) => inCave(at.x, at.y) === ['salt-mummy', 'tallow-shade'].includes(kind))
    expect(wrong).toEqual([])
  })

  test('牆格歸給最近的可走格，一樣近歸石磚：門框兩側的牆在門框線上是石磚，再過去是洞窟', () => {
    expect([[69, 7], [69, 12], [68, 7], [70, 7]].map(([x, y]) => inCave(x!, y!))).toEqual([false, false, false, true])
    expect([inCave(6, 63), inCave(11, 63), inCave(6, 64)]).toEqual([false, false, true])
  })

  test('靠鏡頭那根門柱往洞窟側與正前方各兩格的實心格也是石磚，再過去是洞窟；可走格不受影響', () => {
    for (const gate of gates) {
      const post = gatePosts(map, gate)[1]!
      // i 往洞窟、j 離開走道；兩座門的洞窟都在座標較大的那一側。
      const at = (i: number, j: number) => gate.along === 'x' ? [post.x + i, post.y + j] as const : [post.x + j, post.y + i] as const
      const ledge = [1, 2].flatMap(i => [0, 1, 2].map(j => at(i, j)))
      expect(ledge.filter(([x, y]) => isWalkable(map, { x, y }) || inCave(x, y))).toEqual([])
      expect([at(3, 0), at(3, 2), at(1, 3)].map(([x, y]) => inCave(x, y))).toEqual([true, true, true])
    }
  })

  test('面向走道的牆和它面向的走道同一區', () => {
    const wrong = []
    for (let y = -1; y < map.height; y++) for (let x = -1; x < map.width; x++) {
      if (isWalkable(map, { x, y })) continue
      for (const face of [{ x: x + 1, y }, { x, y: y + 1 }]) {
        // 門框線上的牆面向洞窟那一格，由石門框蓋住。
        const atGate = gates.some(gate => gateCells(map, gate).some(cell => Math.abs(cell.x - face.x) + Math.abs(cell.y - face.y) <= 1))
        if (isWalkable(map, face) && !atGate && inCave(x, y) !== inCave(face.x, face.y)) wrong.push([x, y])
      }
    }
    expect(wrong).toEqual([])
  })
})

test('整層洞窟每一格都是洞窟，石磚樓層沒有洞窟', () => {
  const room = parseMap(['####', '#,,#', '####'], { x: 1, y: 1 }, [], { name: '' })
  expect([caveZone(room, 'dungeon')(0, 0), caveZone(room, 'foundry')(-3, 9), caveZone(room, 'mine')(2, 1), caveZone(room, 'vault')(1, 1), caveZone(room, 'core')(1, 1)]).toEqual([true, true, true, false, false])
})

describe('深井礦軌的石磚與洞窟分區', () => {
  const shaft = world.maps.shaft!
  const shaftGates = caveFloor('shaft').gates!
  const inShaftCave = caveZone(shaft, 'shaft')
  const shaftKeys = (index: number) => gateCells(shaft, shaftGates[index]!).map(({ x, y }) => x + ',' + y)

  test('兩處石門框跨住寬 4 走道，上樓口在石磚區、下樓口在洞窟區', () => {
    expect([shaftKeys(0), shaftKeys(1)]).toEqual([['30,16', '30,17', '30,18', '30,19'], ['39,45', '40,45', '41,45', '42,45']])
    expect(stairwells(shaft, 'shaft').map(({ kind, at }) => [kind, inShaftCave(at.x, at.y)]).sort()).toEqual([['down', true], ['up', false]])
  })

  test('前段三種淺處怪在石磚區，後段三種深處怪在洞窟區', () => {
    const front = new Set(['coal-centipede', 'ore-bloom', 'rail-haunt'])
    const wrong = shaft.monsterSpawns.filter(({ kind, at }) => inShaftCave(at.x, at.y) === front.has(kind))
    expect(wrong).toEqual([])
  })

  test('面向走道的牆和它面向的走道同一區', () => {
    const wrong = []
    for (let y = -1; y < shaft.height; y++) for (let x = -1; x < shaft.width; x++) {
      if (isWalkable(shaft, { x, y })) continue
      for (const face of [{ x: x + 1, y }, { x, y: y + 1 }]) {
        const atGate = shaftGates.some(gate => gateCells(shaft, gate).some(cell => Math.abs(cell.x - face.x) + Math.abs(cell.y - face.y) <= 1))
        if (isWalkable(shaft, face) && !atGate && inShaftCave(x, y) !== inShaftCave(face.x, face.y)) wrong.push([x, y])
      }
    }
    expect(wrong).toEqual([])
  })
})
