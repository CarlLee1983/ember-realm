import { describe, expect, test } from 'vitest'
import { caveFloors, type CaveId } from '../data/caves'
import { caveStairwellArt, stairwellArtScale } from '../data/stairwell-art'
import { world } from '../data/world'
import { bakedAlpha } from './baked-png'
import { caveRock, rockDepth } from './cave-rock'
import { caveZone } from './cave-zone'
import { drawStairwell, stairwells } from './stairwell'

const sheet = import.meta.glob('/public/detail/props/stairwell-down-cave.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>

/** 下樓口每一片圖在場景裡的左上角與深度。 */
function pieces(site: ReturnType<typeof stairwells>[number]) {
  const drawn: { index: number; x: number; y: number; depth: number }[] = []
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: (x: number, y: number, _key: string, frame: string) => {
        const piece = caveStairwellArt.down.pieces[Number(frame)]!
        const entry = { index: Number(frame), x: x - piece.w / stairwellArtScale / 2, y, depth: 0 }
        drawn.push(entry)
        const image = { setOrigin: () => image, setScale: () => image, setTint: () => image, setDepth: (depth: number) => (entry.depth = depth, image) }
        return image
      },
    },
  }
  drawStairwell(scene as never, site, { tint: 0, cave: true }, () => {})
  return drawn
}

describe.each(Object.keys(caveFloors) as CaveId[])('%s 下樓口', id => {
  const map = world.maps[id]!
  const inCave = caveZone(map, id)

  test('石階、護欄與拱門的像素不被岩石蓋住', async () => {
    const alpha = await bakedAlpha(Object.values(sheet)[0]!)
    const rock = caveRock(map, id)
    const sites = stairwells(map, id).filter(site => site.kind === 'down' && inCave(site.at.x, site.at.y))
    expect(sites).toHaveLength(1)
    const covered: number[][] = []
    for (const { index, x, y, depth } of pieces(sites[0]!)) {
      const piece = caveStairwellArt.down.pieces[index]!
      for (let v = 1; v < piece.h; v += stairwellArtScale * 2) for (let u = 1; u < piece.w; u += stairwellArtScale * 2) {
        if (alpha(piece.u + u, piece.v + v) < 128) continue
        const at = { x: x + u / stairwellArtScale, y: y + v / stairwellArtScale }
        const hit = rock.pixel(at.x, at.y)
        if (hit?.standing && rockDepth(hit.row) > depth) covered.push([index, Math.round(hit.x * 10) / 10, Math.round(hit.y * 10) / 10, Math.round(hit.z)])
      }
    }
    const span = (at: 1 | 2 | 3) => covered.length ? [Math.min(...covered.map(c => c[at]!)), Math.max(...covered.map(c => c[at]!))] : []
    expect({ count: covered.length, pieces: [...new Set(covered.map(c => c[0]))], x: span(1), y: span(2), z: span(3) }).toEqual({ count: 0, pieces: [], x: [], y: [], z: [] })
  }, 60_000)
})
