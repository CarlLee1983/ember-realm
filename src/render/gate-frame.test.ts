import { describe, expect, test } from 'vitest'
import { isWalkable } from '../core/map'
import { caveFloor } from '../data/caves'
import { gateFrameArt, gateFrameArtScale } from '../data/gate-frame-art'
import { world } from '../data/world'
import { bakedAlpha } from './baked-png'
import { caveRock, rockDepth } from './cave-rock'
import { gateCells, gatePosts } from './cave-zone'
import { glazeTint } from './dungeon-terrain'
import { drawGateFrames } from './gate-frame'
import { depthOf, project } from './iso'

const map = world.maps.crypt!

function drawn(mapId = 'crypt', on = map) {
  const pieces: { depth: number; tint: number; cell: { x: number; y: number } }[] = []
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: () => {
        const image = { depth: 0, tint: 0, setOrigin: () => image, setScale: () => image,
          setDepth: (depth: number) => (image.depth = depth, image), setTint: (tint: number) => (image.tint = tint, image) }
        return image
      },
    },
  }
  drawGateFrames(scene as never, on, mapId, glazeTint(mapId), (image, cell) => pieces.push(Object.assign(image, { cell }) as never))
  return pieces
}

test('沒有門框的樓層與走道對不上寬度的地圖不畫', () => {
  expect([drawn('dungeon', world.maps.dungeon!), drawn('vault', world.maps.vault!)]).toEqual([[], []])
  const narrow = { ...map, terrain: map.terrain.map((row, y) => y === 11 ? row.map(() => 'building' as const) : row) }
  expect(drawn('crypt', narrow).map(piece => piece.cell.y)).toEqual([63, 63])
})

async function sheet() {
  const files = import.meta.glob('/public/detail/props/gate-frame.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>
  return bakedAlpha(Object.values(files)[0]!)
}

describe.each(caveFloor('crypt').gates!.map((gate, index) => ({ gate, index, along: gate.along })))('沿 $along 走道的門框', ({ gate, index }) => {
  const cells = gateCells(map, gate)
  const posts = gatePosts(map, gate)
  const own = () => drawn().slice(index * 2, index * 2 + 2)
  const alphaAt = async () => {
    const texel = await sheet()
    return (post: number, worldX: number, worldY: number) => {
      const piece = gateFrameArt.pieces[gate.along][post]!, origin = project(cells[0]!)
      const i = Math.floor((worldX - origin.x - piece.x) * gateFrameArtScale), j = Math.floor((worldY - origin.y - piece.y) * gateFrameArtScale)
      return i < 0 || j < 0 || i >= piece.w || j >= piece.h ? 0 : texel(piece.u + i, piece.v + j)
    }
  }

  test('兩根柱子立在走道兩側的牆格，照樓層牆面色調染色，排在自己那一格之後、下一排之前', () => {
    expect(own().map(piece => piece.cell)).toEqual(posts)
    for (const { cell, depth, tint } of own()) {
      expect(isWalkable(map, cell)).toBe(false)
      expect(depth).toBeGreaterThan(depthOf(cell))
      expect(depth).toBeLessThan(depthOf(cell) + 1)
      expect(tint).toBe(glazeTint('crypt'))
    }
  })

  // 定案樣張：靠鏡頭那根的柱腳埋在磚台裡，只露出牆頂（高 56）以上的半截。
  test('靠鏡頭那根只露出牆頂以上，遠的那根連柱礎都看得到', async () => {
    const alpha = await alphaAt()
    const lowest = own().map(({ cell }, post) => {
      const foot = project(cell)
      let low = -Infinity
      for (let y = foot.y - 120; y < foot.y + 32; y++) for (let x = foot.x - 40; x <= foot.x + 40; x++) {
        if (alpha(post, x, y) >= 128) low = y - foot.y
      }
      return low
    })
    expect(lowest[0]).toBeGreaterThan(0)
    // 牆頂平面在腳點上方 56，柱身斷面的下緣最多再低半格。
    expect(lowest[1]).toBeLessThanOrEqual(-56 + 16)
  })

  // 靠鏡頭那根沒有烘柱腳，岩石疊到柱身是前後關係本來如此。
  test('遠的那根柱腳正面的碎石不蓋住柱子', async () => {
    const alpha = await alphaAt()
    const rock = caveRock(map, 'crypt')
    // 洞窟在走道座標較大的一側：沿 x 的門框在畫面右邊，沿 y 的在左邊。
    const cave = gate.along === 'x' ? 1 : -1
    const covered = own().slice(0, 1).map(({ cell, depth }, post) => {
      const piece = gateFrameArt.pieces[gate.along][post]!, origin = project(cells[0]!)
      let count = 0
      for (let j = 0; j < piece.h; j += gateFrameArtScale * 2) for (let i = 0; i < piece.w; i += gateFrameArtScale * 2) {
        const x = origin.x + piece.x + (i + .5) / gateFrameArtScale, y = origin.y + piece.y + (j + .5) / gateFrameArtScale
        // 旁邊那格牆本來就擋住柱子靠洞窟的一角，只看柱身中線另一邊。
        if ((x - project(cell).x) * cave > 0 || alpha(post, x, y) < 128) continue
        const hit = rock.pixel(x, y)
        if (hit?.standing && rockDepth(hit.row) > depth) count++
      }
      return count
    })
    expect(covered).toEqual([0])
  }, 60_000)

  test('柱子不切到站在它前面的角色，也不蓋住走道中線', async () => {
    const alpha = await alphaAt()
    const body = Array.from({ length: 16 }, (_, row) => -56 + row * 4).flatMap(dy => [-12, -6, 0, 6, 12].map(dx => ({ dx, dy })))
    const cut: number[][] = []
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      if (!isWalkable(map, { x, y })) continue
      const feet = project({ x, y })
      own().forEach(({ cell, depth }, post) => {
        // 柱子畫在角色之上、角色卻不在柱子後面，就是切到身體。
        if (depth <= depthOf({ x, y }) || x + y < depthOf(cell)) return
        if (body.some(({ dx, dy }) => alpha(post, feet.x + dx, feet.y + dy) > 0)) cut.push([x, y, post])
      })
    }
    expect(cut).toEqual([])
    const middle = project({ x: (cells[0]!.x + cells.at(-1)!.x) / 2, y: (cells[0]!.y + cells.at(-1)!.y) / 2 })
    expect([0, 1].map(post => alpha(post, middle.x, middle.y - 30))).toEqual([0, 0])
    // 兩根柱子在自己的牆格牆頂上方是實心的。
    own().forEach(({ cell }, post) => expect(alpha(post, project(cell).x, project(cell).y - 70)).toBe(255))
  })
})

describe('深井礦軌的兩座石門框', () => {
  const shaft = world.maps.shaft!
  const gates = caveFloor('shaft').gates!

  test('兩座門框共 4 根柱子，立在實牆上並照 shaft 牆面色調染色', () => {
    const pieces = drawn('shaft', shaft)
    expect(pieces).toHaveLength(4)
    const expected = gates.flatMap(gate => gatePosts(shaft, gate))
    expect(pieces.map(piece => piece.cell)).toEqual(expected)
    for (const { cell, depth, tint } of pieces) {
      expect(isWalkable(shaft, cell)).toBe(false)
      expect(depth).toBeGreaterThan(depthOf(cell))
      expect(depth).toBeLessThan(depthOf(cell) + 1)
      expect(tint).toBe(glazeTint('shaft'))
    }
  })

  test('柱子不蓋住走道中線', async () => {
    const texel = await sheet()
    for (const gate of gates) {
      const cells = gateCells(shaft, gate)
      const origin = project(cells[0]!)
      const middle = project({ x: (cells[0]!.x + cells.at(-1)!.x) / 2, y: (cells[0]!.y + cells.at(-1)!.y) / 2 })
      const hit = [0, 1].map(post => {
        const piece = gateFrameArt.pieces[gate.along][post]!
        const i = Math.floor((middle.x - origin.x - piece.x) * gateFrameArtScale)
        const j = Math.floor((middle.y - 30 - origin.y - piece.y) * gateFrameArtScale)
        return i < 0 || j < 0 || i >= piece.w || j >= piece.h ? 0 : texel(piece.u + i, piece.v + j)
      })
      expect(hit).toEqual([0, 0])
    }
  })
})
