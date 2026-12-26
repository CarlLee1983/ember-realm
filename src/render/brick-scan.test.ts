/** 石磚區逐格掃過：畫在角色之上的石磚陳設，一定要是立在角色前面那幾排的。 */
import { describe, expect, test } from 'vitest'
import { isWalkable, type Tile } from '../core/map'
import { bossArchArt, bossArchArtScale } from '../data/boss-arch-art'
import { gateFrameArt, gateFrameArtScale } from '../data/gate-frame-art'
import { stairwellArt, stairwellArtScale } from '../data/stairwell-art'
import { world } from '../data/world'
import { bakedAlpha } from './baked-png'
import { drawBossArch, hasBossArch } from './boss-arch'
import { caveZone } from './cave-zone'
import { dungeonWalls, glazeTint, wallFixtures } from './dungeon-terrain'
import { drawGateFrames } from './gate-frame'
import { depthOf, project, TILE } from './iso'
import { drawStairwell, stairwells } from './stairwell'

const sheets = import.meta.glob('/public/detail/props/{gate-frame,boss-arch,stairwell-down,stairwell-up}.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>
const sheet = (name: string) => bakedAlpha(sheets[`/public/detail/props/${name}.png`]!)

/** 一件陳設：畫面上這一點有沒有蓋到、深度、立在哪一排。 */
interface Piece {
  readonly name: string
  readonly depth: number
  readonly row: number
  readonly box: readonly [left: number, top: number, right: number, bottom: number]
  readonly covers: (x: number, y: number) => boolean
}

/** 立起來的一格石牆：往下退不超過牆高就落在自己那一格的菱形上。 */
function block(cell: Tile, height: number): Piece {
  const at = project(cell)
  const inside = (x: number, y: number) => Math.abs(x - at.x) / (TILE.width / 2) + Math.abs(y - at.y) / (TILE.height / 2) < 1
  return {
    name: 'wall', depth: depthOf(cell), row: cell.x + cell.y,
    box: [at.x - TILE.width / 2, at.y - height - TILE.height / 2, at.x + TILE.width / 2, at.y + TILE.height / 2],
    covers: (x, y) => { for (let z = 0; z <= height; z += 4) if (inside(x, y + z)) return true; return false },
  }
}

function fixture(cell: Tile, { key, x, y, size, originY, depth }: ReturnType<typeof wallFixtures>[number]): Piece {
  const box = [x - size / 2, y - size * originY, x + size / 2, y + size * (1 - originY)] as const
  return { name: key, depth, row: cell.x + cell.y, box, covers: (px, py) => px > box[0] && px < box[2] && py > box[1] && py < box[3] }
}

/** 照烘焙圖的切片：記下場景實際擺的位置與深度，蓋不蓋得到看不透明度。 */
function sprites(name: string, atlas: readonly { u: number; v: number; w: number; h: number }[], scale: number, alpha: (u: number, v: number) => number,
  draw: (scene: never, add: (image: unknown, cell: Tile | null) => void) => void): Piece[] {
  const pieces: Piece[] = []
  const images = new Map<unknown, { frame?: string; x: number; y: number; depth: number }>()
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: (x: number, y: number, _key: string, frame?: string) => {
        const state = { frame, x, y, depth: 0 }
        const image = { setOrigin: () => image, setScale: () => image, setTint: () => image, setDisplaySize: () => image, setDepth: (depth: number) => (state.depth = depth, image) }
        images.set(image, state)
        return image
      },
    },
  }
  draw(scene as never, (image, cell) => {
    const { frame, x, y, depth } = images.get(image)!
    if (frame === undefined || !cell) return
    // 門框的切片名帶走向前綴，y 那組在清單裡排在 x 後面。
    const piece = atlas[Number(frame.replace(/\D/g, '')) + (frame.startsWith('y') ? atlas.length / 2 : 0)]!
    const left = x - piece.w / scale / 2
    pieces.push({
      name, depth, row: cell.x + cell.y, box: [left, y, left + piece.w / scale, y + piece.h / scale],
      covers: (px, py) => {
        const u = Math.floor((px - left) * scale), v = Math.floor((py - y) * scale)
        return u >= 0 && v >= 0 && u < piece.w && v < piece.h && alpha(piece.u + u, piece.v + v) > 127
      },
    })
  })
  return pieces
}

async function furnishings(mapId: 'crypt' | 'vault' | 'shaft' | 'core' | 'temple' | 'sanctum' | 'altar' | 'cistern' | 'tower-2f' | 'tower-3f' | 'tower-4f' | 'tower-5f' | 'tower-6f') {
  const map = world.maps[mapId]!
  const pieces: Piece[] = []
  for (const wall of dungeonWalls(map, mapId)) {
    if (wall.fade?.every(alpha => alpha === 0)) continue
    pieces.push(block(wall, wall.height))
    pieces.push(...wallFixtures(wall, true).map(each => fixture(wall, each)))
  }
  const gateAlpha = await sheet('gate-frame')
  const gates = [...gateFrameArt.pieces.x, ...gateFrameArt.pieces.y]
  pieces.push(...sprites('gate-frame', gates, gateFrameArtScale, gateAlpha, (scene, add) =>
    drawGateFrames(scene, map, mapId, glazeTint(mapId), (image, cell) => add(image, cell))))
  if (hasBossArch(mapId, map)) {
    pieces.push(...sprites('boss-arch', bossArchArt.pieces, bossArchArtScale, await sheet('boss-arch'), (scene, add) =>
      drawBossArch(scene, 0, (image, tiles) => add(image, tiles[0] ?? null), mapId)))
  }
  const inCave = caveZone(map, mapId)
  for (const site of stairwells(map, mapId).filter(site => !inCave(site.at.x, site.at.y))) {
    pieces.push(...sprites('stairwell', stairwellArt[site.kind].pieces, stairwellArtScale, await sheet('stairwell-' + site.kind), (scene, add) =>
      drawStairwell(scene, site, { tint: 0 }, add)))
  }
  return pieces
}

/** 站在格心的角色身上的取樣點（相對腳點的像素）：腳下的圈到頭頂。 */
const body = Array.from({ length: 16 }, (_, row) => -56 + row * 4).flatMap(dy => [-12, -6, 0, 6, 12].map(dx => ({ dx, dy })))

describe.each(['crypt', 'vault', 'shaft', 'core', 'temple', 'sanctum', 'altar', 'cistern', 'tower-2f', 'tower-3f', 'tower-4f', 'tower-5f', 'tower-6f'] as const)('%s 石磚區逐格掃過', id => {
  test('背後的牆與陳設不切到身體', async () => {
    const map = world.maps[id]!
    const inCave = caveZone(map, id)
    const pieces = await furnishings(id)
    const cells = Array.from({ length: map.width * map.height }, (_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }))
      .filter(cell => isWalkable(map, cell) && !inCave(cell.x, cell.y))
    const cut = cells.flatMap(cell => {
      const feet = project(cell), depth = depthOf(cell)
      return pieces.filter(piece => piece.depth > depth && piece.row <= cell.x + cell.y
        && piece.box[0] < feet.x + 12 && piece.box[2] > feet.x - 12 && piece.box[1] < feet.y + 4 && piece.box[3] > feet.y - 56
        && body.some(({ dx, dy }) => piece.covers(feet.x + dx, feet.y + dy)))
        .map(piece => [cell.x, cell.y, piece.name])
    })
    // 掃過的格數寫死：地圖改了或篩選壞掉，這裡會先紅。
    expect({ cells: cells.length, cut }).toEqual({ cells: { crypt: 1282, vault: 2227, shaft: 1237, core: 2122, temple: 2930, sanctum: 2951, altar: 2124, cistern: 1890, 'tower-2f': 2214, 'tower-3f': 2112, 'tower-4f': 2171, 'tower-5f': 1348, 'tower-6f': 1265 }[id], cut: [] })
  }, 60_000)
})
