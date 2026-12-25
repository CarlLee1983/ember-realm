import { expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { classes } from '../data/classes'
import { skills } from '../data/skills'
import { quests } from '../data/quests'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { parseMap, type GameMap, type Terrain, type Tile } from './map'
import { mulberry32 } from './random'
import { bossKind, createGameWithCharacter } from './test-support'
import { completeZones, testZone } from './test-worlds'
import type { World } from './world'

// 一格 3×3 的小圖排在九宮格的外圈：甲鎮、野、乙鎮、野、丙鎮，剩下的三張野外把丙鎮接回甲鎮成環。
const ringCells: readonly (readonly [string, number, number])[] = [
  ['a', 0, 0], ['w1', 1, 0], ['b', 2, 0], ['w2', 2, 1], ['c', 2, 2], ['w3', 1, 2], ['w4', 0, 2], ['w5', 0, 1],
]
const towns = new Set(['a', 'b', 'c'])

/** 依序相鄰的兩格各開一道口並放一對場景切換點；沒列進 links 的那一邊是牆。 */
function chainWorld(cells: typeof ringCells, links: readonly (readonly [string, string])[]): World {
  const at = new Map(cells.map(([id, x, y]) => [id, { x, y }]))
  const sides = (id: string) => links.flatMap(([from, to]) => (from === id ? [to] : to === id ? [from] : [])).map(other => {
    const d = { x: at.get(other)!.x - at.get(id)!.x, y: at.get(other)!.y - at.get(id)!.y }
    return { other, gate: { x: 1 + d.x, y: 1 + d.y }, landing: { x: 1 - d.x, y: 1 - d.y } }
  })
  const build = (id: string): GameMap => {
    const open = new Set(['1,1', ...sides(id).map(({ gate }) => gate.x + ',' + gate.y)])
    const rows = [0, 1, 2].map(y => [0, 1, 2].map(x => (open.has(x + ',' + y) ? '.' : '#')).join(''))
    const portals = sides(id).map(({ other, gate }) => ({ at: gate, to: other, arrival: { x: 1, y: 1 } }))
    const settled = towns.has(id)
    return parseMap(rows, { x: 1, y: 1 }, [], {
      name: id,
      portals,
      ...(settled ? { settlement: { id, name: id, teleportFee: 0 }, safeZone: [{ x: 0, y: 0, width: 3, height: 3 }] } : { entrance: { x: 1, y: 1 } }),
    })
  }
  const wild = cells.filter(([id]) => !towns.has(id)).map(([id]) => id)
  return completeZones({
    maps: Object.fromEntries(cells.map(([id]) => [id, build(id)])),
    outdoors: Object.fromEntries(cells.map(([id, x, y]) => [id, { x: x * 3, y: y * 3 }])),
    start: 'a',
    zones: wild.map(id => testZone(id, 'a')),
  })
}

const ring: readonly (readonly [string, string])[] = ringCells.map(([id], i) => [id, ringCells[(i + 1) % ringCells.length]![0]])
const broken = (from: string, to: string) => ring.filter(([a, b]) => a !== from || b !== to)
const enter = (world: World) => () => createGameWithCharacter(world, { monsterKinds: { boss: bossKind() } })

it('三座據點首尾相接成環，通過', () => {
  expect(enter(chainWorld(ringCells, ring))).not.toThrow()
})

it('只剩一條線的戶外據點路網被擋下', () => {
  expect(enter(chainWorld(ringCells, broken('w3', 'w4')))).toThrow('據點之間沒有成環')
})

it('不在戶外的通道不算路：用獨立場景把兩端接起來仍是一條線', () => {
  const world = chainWorld(ringCells, broken('w3', 'w4'))
  const through = (id: string, at: Tile, arrival: Tile): World['maps'][string] => ({ ...world.maps[id]!, portals: [...world.maps[id]!.portals, { at, to: 'cave', arrival }] })
  const cave = parseMap(['....'], { x: 1, y: 0 }, [], {
    name: '洞窟', entrance: { x: 1, y: 0 },
    portals: [{ at: { x: 0, y: 0 }, to: 'w3', arrival: { x: 1, y: 1 } }, { at: { x: 3, y: 0 }, to: 'w4', arrival: { x: 1, y: 1 } }],
  })
  const open = (map: World['maps'][string], tile: Tile) => ({ ...map, terrain: map.terrain.map((row, y) => row.map((kind, x): Terrain => (x === tile.x && y === tile.y ? map.terrain[1]![1]! : kind))) })
  const joined: World = {
    ...world,
    maps: { ...world.maps, w3: open(through('w3', { x: 1, y: 0 }, { x: 1, y: 0 }), { x: 1, y: 0 }), w4: open(through('w4', { x: 0, y: 1 }, { x: 2, y: 0 }), { x: 0, y: 1 }), cave },
    zones: [...world.zones, testZone('cave', 'a')],
  }
  expect(enter(completeZones(joined))).toThrow('據點之間沒有成環')
})

it('戶外只有兩座據點時不檢查', () => {
  const cells = ringCells.slice(0, 3)
  expect(enter(chainWorld(cells, [['a', 'w1'], ['w1', 'b']]))).not.toThrow()
})

it('正式大陸拿掉高地到灰沼的山口後只剩一條線，會被擋下', () => {
  const seal = (id: string, to: string): World['maps'][string] => {
    const map = huntWorld.maps[id]!
    const shut = new Set(map.portals.filter(p => p.to === to).map(p => p.at.x + ',' + p.at.y))
    return {
      ...map,
      portals: map.portals.filter(p => p.to !== to),
      terrain: map.terrain.map((row, y) => row.map((kind, x): Terrain => (shut.has(x + ',' + y) ? 'cliff' : kind))),
    }
  }
  const sealed: World = { ...huntWorld, maps: { ...huntWorld.maps, highlands: seal('highlands', 'marsh'), marsh: seal('marsh', 'highlands') } }
  const start = (world: World) => () => createGame({ ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1) })
  expect(start(huntWorld)).not.toThrow()
  expect(start(sealed)).toThrow('據點之間沒有成環')
})
