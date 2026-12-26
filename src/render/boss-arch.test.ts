import { expect, test } from 'vitest'
import { isWalkable, type Tile } from '../core/map'
import { world } from '../data/world'
import { bossArchArt, bossArchArtScale } from '../data/boss-arch-art'
import { houndTrial } from '../dev-trials'
import { bakedAlpha } from './baked-png'
import { bossArch, bossArches, drawBossArch, hasBossArch } from './boss-arch'
import { dungeonWalls, glazeTint } from './dungeon-terrain'
import { obscuresActor } from './map-decor'
import { depthOf, project } from './iso'

const map = world.maps.vault!
const { x: left, y: row } = bossArch.at
const right = left + bossArch.width - 1

/** 假場景記下拱門每一片的擺法與它指到的格子。 */
function drawn(tint = 0xffffff) {
  const pieces: { key: string; frame?: string; x: number; y: number; originX: number; originY: number; displayWidth: number; displayHeight: number; depth: number; tint: number; tiles: readonly Tile[] }[] = []
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: (x: number, y: number, key: string, frame?: string) => {
        const size = frame === undefined ? undefined : bossArchArt.pieces[Number(frame)]
        const state = { key, frame, x, y, originX: .5, originY: .5, displayWidth: (size?.w ?? 0) / bossArchArtScale, displayHeight: (size?.h ?? 0) / bossArchArtScale, depth: 0, tint: 0xffffff }
        const image = {
          state,
          setOrigin: (originX: number, originY: number) => (Object.assign(state, { originX, originY }), image),
          setDisplaySize: (displayWidth: number, displayHeight: number) => (Object.assign(state, { displayWidth, displayHeight }), image),
          setDepth: (depth: number) => (state.depth = depth, image),
          setTint: (value: number) => (state.tint = value, image),
          setScale: () => image,
        }
        return image
      },
    },
  }
  drawBossArch(scene as never, tint, (image, tiles) => pieces.push({ ...(image as unknown as { state: Omit<(typeof pieces)[number], 'tiles'> }).state, tiles }))
  return pieces
}

const stone = () => drawn().filter(piece => piece.key === 'props/boss-arch')

test('拱門跨在直廊接首領房的那一排：開口寬四格可走，兩側是實牆，後面是首領房', () => {
  const walkable = (x: number, y: number) => isWalkable(map, { x, y })
  expect([left - 1, left, right, right + 1].map(x => walkable(x, row))).toEqual([false, true, true, false])
  expect([left - 1, right + 1].map(x => walkable(x, row + 1))).toEqual([false, false])
  expect([left - 1, right + 1].map(x => walkable(x, row - 1))).toEqual([true, true])
})

test('拱門只立在有那段開口的封印地庫：E2E 的石室與其他地圖沒有', () => {
  expect(hasBossArch('vault', map)).toBe(true)
  expect(hasBossArch('crypt', map)).toBe(false)
  expect(hasBossArch('vault', houndTrial().maps.vault!)).toBe(false)
})

test('石柱示意換成拱門：拱腳下的兩格牆壓低且不掛陳設，整層沒有牆頂陳設', () => {
  const walls = dungeonWalls(map, 'vault')
  const under = walls.filter(wall => wall.y === row && (wall.x === left - 1 || wall.x === right + 1))
  expect(under.map(wall => [wall.height, wall.torch, wall.alcove, wall.pilaster, wall.prop])).toEqual(Array(2).fill([8, undefined, undefined, undefined, undefined]))
  expect(walls.filter(wall => wall.prop)).toEqual([])
})

/** 切片在畫面上的左右範圍是否碰到站在 at 的角色身體。 */
const overlaps = (piece: { x: number; displayWidth: number }, at: Tile) => Math.abs(piece.x - project(at).x) < piece.displayWidth / 2 + 12

test.each([
  ['直廊裡的角色蓋在拱門前面', 1, 'front'],
  ['首領房裡的怪蓋在拱門後面', -1, 'behind'],
] as const)('%s', (_, dy, side) => {
  let seen = 0
  for (let x = left - 1; x <= right + 2; x++) {
    const at = { x, y: row + dy }
    if (!isWalkable(map, at)) continue
    for (const piece of drawn().filter(piece => overlaps(piece, at))) {
      seen++
      if (side === 'front') expect(piece.depth, `${x}: ${piece.depth}`).toBeLessThan(depthOf(at))
      else expect(piece.depth, `${x}: ${piece.depth}`).toBeGreaterThan(depthOf(at))
    }
  }
  expect(seen).toBeGreaterThan(3)
})

test('站在拱門正下方中央兩格不讓拱門淡出，躲到拱腳後面才淡出', () => {
  const faded = (at: Tile) => drawn().some(piece => obscuresActor(piece, project(at)))
  expect([left + 1, left + 2].map(x => faded({ x, y: row }))).toEqual([false, false])
  expect(faded({ x: left - 1, y: row - 1 })).toBe(true)
  expect(faded({ x: left + 1, y: row + 1 })).toBe(false)
  // 右拱腳的側面蓋得到首領房裡緊貼它的那一格。
  expect(faded({ x: right + 1, y: row - 1 })).toBe(true)
})

test('只有兩座拱腳指到背後的牆格並擋住點擊，開口上方的石材點得穿', () => {
  const tiles = new Set(stone().flatMap(piece => piece.tiles.map(tile => `${tile.x},${tile.y}`)))
  expect([...tiles].sort()).toEqual([`${right + 1},${row}`, `${left - 1},${row}`].sort())
  for (const piece of stone().filter(piece => piece.tiles.length === 0)) expect(piece.depth).toBeGreaterThan(depthOf({ x: left - 1, y: row }) + .5)
})

test('石材照樓層牆面色調染色，牆燈掛在兩座拱腳上', () => {
  const tint = glazeTint('vault')
  expect(drawn(tint).filter(piece => piece.key === 'props/boss-arch').every(piece => piece.tint === tint)).toBe(true)
  const sconces = drawn().filter(piece => piece.key === 'props/wall-sconce')
  expect(sconces).toHaveLength(2)
  expect(sconces[0]!.x).toBeLessThan(project({ x: left, y: row }).x)
  expect(sconces[1]!.x).toBeGreaterThan(project({ x: right, y: row }).x)
  // 燈座掛在烘焙時打暖光的同一個位置。
  expect(sconces.map(piece => [piece.x, piece.y])).toEqual(bossArchArt.lamps.map(lamp => {
    const at = project({ x: left + lamp.x, y: row + lamp.y })
    return [at.x, at.y - lamp.z]
  }))
})

/** 拱門切片拼回畫面座標後的不透明度。 */
async function alphaOf() {
  const files = import.meta.glob('/public/detail/props/boss-arch.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>
  const texel = await bakedAlpha(Object.values(files)[0]!)
  return (worldX: number, worldY: number) => {
    const origin = project(bossArch.at)
    return bossArchArt.pieces.reduce((most, piece) => {
      const i = Math.floor((worldX - origin.x - piece.x) * bossArchArtScale), j = Math.floor((worldY - origin.y - piece.y) * bossArchArtScale)
      return i < 0 || j < 0 || i >= piece.w || j >= piece.h ? most : Math.max(most, texel(piece.u + i, piece.v + j))
    }, 0)
  }
}

test('拱門正面挖空到拱頂、上方是不透明的石材，高度照定案樣張', async () => {
  const alpha = await alphaOf()
  // 正面在開口那一排的南緣；(x, z) 落在畫面的 project({ x, y: row + .5 }) 再往上 z 像素。
  const at = (x: number, z: number) => { const face = project({ x, y: row + .5 }); return alpha(face.x, face.y - z) }
  const middle = left + (bossArch.width - 1) / 2
  expect([20, 60, 100].map(z => at(middle, z))).toEqual([0, 0, 0])
  expect([126, 142].map(z => at(middle, z))).toEqual([255, 255])
  for (const x of [left - 1, right + 1]) expect([20, 60, 100, 130].map(z => at(x, z))).toEqual([255, 255, 255, 255])
  // 右拱腳朝東的側面也在圖裡：門樓東緣比右邊牆格的格心再外半格。
  const side = project({ x: right + 1.5, y: row })
  expect([20, 60, 100, 130].map(z => alpha(side.x - 2, side.y - z))).toEqual([255, 255, 255, 255])
})

test('熔核監工層首領拱門跨在 (61,16) 寬四格開口，兩側拱腳壓低並用 core 色調', () => {
  const core = world.maps.core!
  const spec = bossArches.core!
  expect(hasBossArch('core', core)).toBe(true)
  expect([spec.at.x - 1, spec.at.x, spec.at.x + spec.width - 1, spec.at.x + spec.width].map(x => isWalkable(core, { x, y: spec.at.y }))).toEqual([false, true, true, false])
  const walls = dungeonWalls(core, 'core')
  const under = walls.filter(wall => wall.y === spec.at.y && (wall.x === spec.at.x - 1 || wall.x === spec.at.x + spec.width))
  expect(under.map(wall => [wall.height, wall.torch, wall.alcove, wall.pilaster, wall.prop])).toEqual(Array(2).fill([8, undefined, undefined, undefined, undefined]))
  const pieces: number[] = []
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: () => {
        const image = { setOrigin: () => image, setDisplaySize: () => image, setDepth: () => image, setScale: () => image, setTint: (t: number) => (pieces.push(t), image) }
        return image
      },
    },
  }
  drawBossArch(scene as never, glazeTint('core'), () => {}, 'core')
  expect(pieces.length).toBeGreaterThan(0)
  expect(pieces.every(t => t === glazeTint('core'))).toBe(true)
})

test('殘燼聖壇首領拱門跨在 (61,16) 寬四格開口，兩側拱腳壓低並用 altar 色調', () => {
  const altar = world.maps.altar!
  const spec = bossArches.altar!
  expect(hasBossArch('altar', altar)).toBe(true)
  expect([spec.at.x - 1, spec.at.x, spec.at.x + spec.width - 1, spec.at.x + spec.width].map(x => isWalkable(altar, { x, y: spec.at.y }))).toEqual([false, true, true, false])
  const walls = dungeonWalls(altar, 'altar')
  const under = walls.filter(wall => wall.y === spec.at.y && (wall.x === spec.at.x - 1 || wall.x === spec.at.x + spec.width))
  expect(under.map(wall => [wall.height, wall.torch, wall.alcove, wall.pilaster, wall.prop])).toEqual(Array(2).fill([8, undefined, undefined, undefined, undefined]))
  const pieces: number[] = []
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: () => {
        const image = { setOrigin: () => image, setDisplaySize: () => image, setDepth: () => image, setScale: () => image, setTint: (t: number) => (pieces.push(t), image) }
        return image
      },
    },
  }
  drawBossArch(scene as never, glazeTint('altar'), () => {}, 'altar')
  expect(pieces.length).toBeGreaterThan(0)
  expect(pieces.every(t => t === glazeTint('altar'))).toBe(true)
})

test('深閘閥室首領拱門跨在 (53,16) 寬四格開口，兩側拱腳壓低並用 cistern 色調', () => {
  const cistern = world.maps.cistern!
  const spec = bossArches.cistern!
  expect(hasBossArch('cistern', cistern)).toBe(true)
  expect([spec.at.x - 1, spec.at.x, spec.at.x + spec.width - 1, spec.at.x + spec.width].map(x => isWalkable(cistern, { x, y: spec.at.y }))).toEqual([false, true, true, false])
  const walls = dungeonWalls(cistern, 'cistern')
  const under = walls.filter(wall => wall.y === spec.at.y && (wall.x === spec.at.x - 1 || wall.x === spec.at.x + spec.width))
  expect(under.map(wall => [wall.height, wall.torch, wall.alcove, wall.pilaster, wall.prop])).toEqual(Array(2).fill([8, undefined, undefined, undefined, undefined]))
  const pieces: number[] = []
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: () => {
        const image = { setOrigin: () => image, setDisplaySize: () => image, setDepth: () => image, setScale: () => image, setTint: (t: number) => (pieces.push(t), image) }
        return image
      },
    },
  }
  drawBossArch(scene as never, glazeTint('cistern'), () => {}, 'cistern')
  expect(pieces.length).toBeGreaterThan(0)
  expect(pieces.every(t => t === glazeTint('cistern'))).toBe(true)
})
