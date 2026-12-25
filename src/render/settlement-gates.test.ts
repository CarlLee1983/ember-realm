import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import { terrainAt } from '../core/map'
import { physicalMap, toWorld, withOverland } from '../core/overland'
import { world } from '../data/world'
import { gateArt } from '../data/gate-art'
import { project } from './iso'
import { obscuresActor } from './map-decor'
import { drawGate, planGates, type SettlementGate } from './settlement-gates'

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

/** 照遊戲的算式畫一座門，收下三片的畫面位置與所屬群組。 */
function draw(gate: SettlementGate) {
  const frames = new Map<string, [number, number]>()
  const scene = {
    textures: { get: () => ({ has: (name: string) => frames.has(name), add: (name: string, _: number, __: number, ___: number, w: number, h: number) => { frames.set(name, [w, h]) } }) },
    add: {
      image: (x: number, y: number, _: string, frame: string) => {
        const [width, height] = frames.get(frame)!
        const image = {
          x, y, depth: 0, originY: .5, displayWidth: width, displayHeight: height,
          setOrigin: (_: number, originY: number) => { image.originY = originY; return image },
          setScale: (scale: number) => { image.displayWidth = width * scale; image.displayHeight = height * scale; return image },
          setDepth: (depth: number) => { image.depth = depth; return image },
        }
        return image
      },
    },
  } as unknown as Phaser.Scene
  const pieces: { image: Phaser.GameObjects.Image; cells: { x: number; y: number }[]; group: object }[] = []
  drawGate(scene, gate, (image, cells, group) => pieces.push({ image, cells, group }))
  return { pieces, frames }
}

test('沒有居民一直被城門擋住', () => {
  // 三片一起淡出，拱底下或後面站著人也不行。
  for (const gate of gates) {
    for (const { image } of draw(gate).pieces) {
      for (const npc of world.maps[gate.id].npcs) expect(obscuresActor(image, project(npc.at)), `${gate.id} ${npc.id}`).toBe(false)
    }
  }
})

test('柱腳不落水，灰冠堡的柱子立在牆格上', () => {
  const overland = withOverland(world)
  for (const { id, along, center, steps } of gates) {
    const map = physicalMap(overland, id)
    for (const side of [-steps / 2, steps / 2]) {
      const foot = along === 'x' ? { x: Math.round(center.x + side), y: center.y } : { x: center.x, y: Math.round(center.y + side) }
      const terrain = terrainAt(map, toWorld(overland, id, foot))
      // 往外退的南門柱腳超出據點地圖，要在實體大陸上查。
      expect(terrain, id).toBeDefined()
      expect(terrain, id).not.toBe('water')
      if (id === 'keep') expect(terrain).toBe('building')
    }
  }
})

test('門分左柱、拱、右柱三片，各照自己的深度，靠鏡頭那根柱子在前，同屬一座門', () => {
  for (const along of ['x', 'y'] as const) {
    const gate = { id: 'keep', style: 'stone', along, center: { x: 10, y: 10 }, steps: 3 } as const
    const { pieces, frames } = draw(gate)
    expect([...frames.keys()]).toEqual([0, 1, 2].map(index => along + index))
    expect([...frames.values()]).toEqual(gateArt.stone[along].parts.map(([, , w, h]) => [w, h]))
    const [left, arch, right] = pieces
    expect(left.image.x).toBeLessThan(arch.image.x)
    expect(arch.image.x).toBeLessThan(right.image.x)
    // 拱下面沒有東西，不佔任何一格。
    expect(arch.cells).toEqual([])
    const [rear, front] = along === 'x' ? [left, right] : [right, left]
    expect(front.cells[0][along]).toBeGreaterThan(rear.cells[0][along])
    expect([rear, arch, front].map(piece => piece.image.depth)).toEqual([19, 20.5, 22])
    expect(pieces.map(piece => piece.group)).toEqual([gate, gate, gate])
  }
})

test('通往獨立場景的出入口不立城門', () => {
  const town = world.maps.town
  const portals = [...town.portals, { at: { x: 0, y: 9 }, to: 'dungeon', arrival: { x: 1, y: 1 } }]
  const extra = planGates({ ...world, maps: { ...world.maps, town: { ...town, portals } } })
  expect(extra).toEqual(gates)
})
