import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import { terrainAt } from '../core/map'
import { world } from '../data/world'
import { drawGate, hides, planGates } from './settlement-gates'

const gates = planGates(world)

test('四個據點通往戶外的每個出入口各立一座門', () => {
  expect(gates.map(({ id, along, center, steps }) => [id, along, center.x, center.y, steps])).toEqual([
    // 爐火鎮南門與餘燼渡南門往外退一排，免得守衛與傳送師一直被柱子擋住。
    ['town', 'x', 11.5, 20, 3],
    ['town', 'y', 41, 9.5, 3],
    ['ferry', 'x', 11.5, 24, 3],
    // 餘燼渡北門四格寬。
    ['ferry', 'x', 10.5, 0, 4],
    ['keep', 'y', 0, 11.5, 3],
    ['keep', 'x', 13.5, 0, 3],
    ['keep', 'x', 13.5, 25, 3],
    // 引燈港兩端是窄堤頭，往內退一排。
    ['port', 'x', 11.5, 1, 3],
    ['port', 'x', 11.5, 22, 3],
  ])
  expect(gates.filter(gate => gate.style === 'harbour').map(gate => gate.id)).toEqual(['port', 'port'])
})

test('沒有居民一直被門柱擋住', () => {
  for (const { id, along, center, steps } of gates) {
    for (const side of [-steps / 2, steps / 2]) {
      const foot = along === 'x' ? { x: Math.round(center.x + side), y: center.y } : { x: center.x, y: Math.round(center.y + side) }
      for (const npc of world.maps[id].npcs) expect(hides(foot, npc.at), `${id} ${npc.id}`).toBe(false)
    }
  }
})

test('柱腳不落水，灰冠堡的柱子立在牆格上', () => {
  for (const { id, along, center, steps } of gates) {
    for (const side of [-steps / 2, steps / 2]) {
      const foot = along === 'x' ? { x: Math.round(center.x + side), y: center.y } : { x: center.x, y: Math.round(center.y + side) }
      const terrain = terrainAt(world.maps[id], foot)
      expect(terrain, id).not.toBe('water')
      if (id === 'keep') expect(terrain).toBe('building')
    }
  }
})

test('門分左柱、拱、右柱三片，各照自己的深度，靠鏡頭那根柱子在前', () => {
  const frames = new Set<string>()
  const scene = {
    textures: { get: () => ({ has: (name: string) => frames.has(name), add: (name: string) => { frames.add(name) } }) },
    add: {
      image: (x: number) => {
        const image = { x, depth: 0, setOrigin: () => image, setScale: () => image, setDepth: (depth: number) => { image.depth = depth; return image } }
        return image
      },
    },
  } as unknown as Phaser.Scene
  for (const along of ['x', 'y'] as const) {
    const pieces: { x: number; depth: number; cells: { x: number; y: number }[] }[] = []
    drawGate(scene, { id: 'keep', style: 'stone', along, center: { x: 10, y: 10 }, steps: 3 },
      (image, cells) => pieces.push({ x: image.x, depth: image.depth, cells }))
    const [left, arch, right] = pieces
    expect(left.x).toBeLessThan(arch.x)
    expect(arch.x).toBeLessThan(right.x)
    // 拱下面沒有東西，不佔任何一格。
    expect(arch.cells).toEqual([])
    const [rear, front] = along === 'x' ? [left, right] : [right, left]
    expect(front.cells[0][along]).toBeGreaterThan(rear.cells[0][along])
    expect([rear.depth, arch.depth, front.depth]).toEqual([19, 20.5, 22])
  }
  expect([...frames].sort()).toEqual(['x0', 'x1', 'x2', 'y0', 'y1', 'y2'])
})

test('通往獨立場景的出入口不立城門', () => {
  const town = world.maps.town
  const portals = [...town.portals, { at: { x: 0, y: 9 }, to: 'dungeon', arrival: { x: 1, y: 1 } }]
  const extra = planGates({ ...world, maps: { ...world.maps, town: { ...town, portals } } })
  expect(extra).toEqual(gates)
})
