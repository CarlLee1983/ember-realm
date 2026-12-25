import { isWalkable, terrainAt, type GameMap, type Tile } from '../core/map'
import type { LandscapeSection } from './landscape-layout'
import { drawEmbeddedSprite, fieldGroundDetailsKey, wastesRelicsKey, type EmbedSpriteOptions } from './overland-details'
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

const grounded = ['drift', 'brush', 'bones'] as const
/** 每款景物烘幾種變化。 */
const variants = 6
const baked = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>()

/** 灰地上各景物用的圖集格與尺寸；枯叢的大小隨變化款不同。 */
function groundProp(kind: (typeof grounded)[number], variant: number) {
  if (kind === 'drift') return { key: fieldGroundDetailsKey, cell: 2, width: 46, height: 32, biome: 'wastes-bone' } as const
  if (kind === 'brush') return { key: 'props/ridge-growth', cell: 5, width: 40 + variant * 3, height: 28 + variant, biome: 'wastes' } as const
  return { key: wastesRelicsKey, cell: 5, width: 50, height: 34, biome: 'wastes-bone' } as const
}

/** 同款景物連同陰影、土床與筆觸先烘成一張小圖；逐件畫漸層，區塊建立會多花上百毫秒。 */
function bake(atlas: HTMLImageElement, cell: number, opts: EmbedSpriteOptions) {
  const { width, height, flip, seed } = opts
  const sprites = baked.get(atlas) ?? new Map<string, HTMLCanvasElement>()
  baked.set(atlas, sprites)
  const key = [cell, width, height, flip, seed].join()
  // 四周留給陰影與土床；腳點在 (`left`, `top`)。
  const left = width * .7 + 4, top = height * .8 + width * .3, size = { w: left * 2, h: top + height * .2 + width * .3 + 4 }
  let sprite = sprites.get(key)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = Math.ceil(size.w * 1.5)
    sprite.height = Math.ceil(size.h * 1.5)
    const paint = sprite.getContext('2d')!
    paint.scale(1.5, 1.5)
    drawEmbeddedSprite(paint, atlas, cell, left, top, opts)
    sprites.set(key, sprite)
  }
  return { sprite, left, top }
}

function embedded(ctx: CanvasRenderingContext2D, atlas: HTMLImageElement, cell: number, x: number, y: number, opts: EmbedSpriteOptions) {
  if (typeof document === 'undefined') return drawEmbeddedSprite(ctx, atlas, cell, x, y, opts)
  const { sprite, left, top } = bake(atlas, cell, opts)
  ctx.drawImage(sprite, x - left, y - top, sprite.width / 1.5, sprite.height / 1.5)
}

/** 載入時先把灰地景物的每款變化烘好，走到西岸時不必在建區塊的當下烘。 */
export function warmWestShore(image: (key: string) => HTMLImageElement) {
  if (typeof document === 'undefined') return
  for (const kind of grounded) {
    for (let variant = 0; variant < variants; variant++) {
      for (const flip of [true, false]) {
        const { key, cell, ...size } = groundProp(kind, variant)
        bake(image(key), cell, { ...size, flip, seed: variant * 37 })
      }
    }
  }
}

export function paintWestShore(ctx: CanvasRenderingContext2D, map: GameMap, tiles: LandscapeSection['ground'],
  image: (key: string) => HTMLImageElement) {
  const props = planWestShore(map, tiles).sort((a, b) => a.tile.x + a.tile.y - b.tile.x - b.tile.y)
  for (const { tile, kind, seed } of props) {
    const at = project(tile)
    const flip = seed % 2 === 0
    const variant = (seed >>> 1) % variants
    if (kind === 'drift' || kind === 'brush' || kind === 'bones') {
      const { key, cell, ...size } = groundProp(kind, variant)
      embedded(ctx, image(key), cell, at.x, at.y + 4, { ...size, flip, seed: variant * 37 })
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
