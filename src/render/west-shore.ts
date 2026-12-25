import { isWalkable, terrainAt, type GameMap, type Tile } from '../core/map'
import type { LandscapeSection } from './landscape-layout'
import { drawEmbeddedSprite, fieldGroundDetailsKey, wastesRelicsKey } from './overland-details'
import { project } from './iso'

type ShoreProp = 'reeds' | 'wreck' | 'anchor' | 'drift' | 'brush' | 'bones'

const around = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const

/**
 * 荒原西岸的岸邊景物：蘆葦、擱淺的船骸與錨長在貼岸的淺水裡，漂流木、枯叢與獸骨散在路外的灰地上。
 * 水裡的東西本來就走不過去，灰地上的都貼地，不會被看成擋路的障礙。
 */
export function planWestShore(map: GameMap, tiles: LandscapeSection['ground']) {
  return tiles.flatMap(({ tile, id, local, terrain }): { tile: Tile; kind: ShoreProp; seed: number }[] => {
    if (id !== 'wastes-west') return []
    const seed = (Math.imul(local.x + 43, 73856093) ^ Math.imul(local.y + 67, 19349663)) >>> 7
    const near = around.map(([dx, dy]) => ({ x: tile.x + dx, y: tile.y + dy }))
    const place = (kind: ShoreProp) => [{ tile, kind, seed }]
    if (terrain === 'water') {
      if (!near.some(next => isWalkable(map, next))) return []
      const roll = seed % 12
      return roll === 0 ? place('wreck') : roll === 1 ? place('anchor') : roll < 6 ? place('reeds') : []
    }
    if (terrain !== 'ash' || near.some(next => ['road', 'rubble'].includes(terrainAt(map, next) ?? ''))) return []
    return seed % 29 === 0 ? place('drift') : seed % 13 === 0 ? place('brush') : seed % 61 === 0 ? place('bones') : []
  })
}

export function paintWestShore(ctx: CanvasRenderingContext2D, map: GameMap, tiles: LandscapeSection['ground'],
  image: (key: string) => HTMLImageElement) {
  const props = planWestShore(map, tiles).sort((a, b) => a.tile.x + a.tile.y - b.tile.x - b.tile.y)
  for (const { tile, kind, seed } of props) {
    const at = project(tile)
    const flip = seed % 2 === 0
    if (kind === 'drift') {
      drawEmbeddedSprite(ctx, image(fieldGroundDetailsKey), 2, at.x, at.y + 4, { width: 46, height: 32, biome: 'wastes-bone', flip, seed })
    } else if (kind === 'brush') {
      drawEmbeddedSprite(ctx, image('props/ridge-growth'), 5, at.x, at.y + 4, { width: 40 + seed % 14, height: 28 + seed % 8, biome: 'wastes', flip, seed })
    } else if (kind === 'bones') {
      drawEmbeddedSprite(ctx, image(wastesRelicsKey), 5, at.x, at.y + 4, { width: 50, height: 34, biome: 'wastes-bone', flip, seed })
    } else {
      const [key, size, sink] = kind === 'reeds' ? ['props/water-reeds', 48 + seed % 16, .78]
        : kind === 'wreck' ? ['props/hull', 92, .76] : ['props/anchor', 40, .72]
      ctx.save()
      ctx.translate(at.x, at.y + 4)
      // 吃水線下的部分裁掉，看起來是擱在淺水裡。
      ctx.beginPath()
      ctx.rect(-size, -size, size * 2, size + size * (.9 - sink))
      ctx.clip()
      if (flip) ctx.scale(-1, 1)
      ctx.drawImage(image(key), -size / 2, -size * sink, size, size)
      ctx.restore()
    }
  }
}
