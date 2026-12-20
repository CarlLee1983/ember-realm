import type { GameMap, Tile } from '../core/map'
import { project } from './iso'
import { lightPool } from './map-decor'

// 以實際連續的矩形礦床為單位，缺角另起一組，不能用外框吞掉通道。
export function planVeins(map: GameMap, id: string) {
  const beds = []
  const used = new Set<number>()
  const free = (x: number, y: number) => map.terrain[y]?.[x] === 'vein' && !used.has(y * map.width + x)
  for (const [y, row] of map.terrain.entries()) for (let x = 0; x < row.length; x++) {
    if (!free(x, y)) continue
    let end = x
    while (free(end, y)) end++
    const tiles: Tile[] = []
    let bottom = y
    extend: for (;; bottom++) {
      for (let i = x; i < end; i++) if (!free(i, bottom)) break extend
      for (let i = x; i < end; i++) {
        tiles.push({ x: i, y: bottom })
        used.add(bottom * map.width + i)
      }
    }
    const center = { x: (x + end - 1) / 2, y: (y + bottom - 1) / 2 }
    const altar = id === 'vault' && x === 28 && y === 26 && end === 31 && bottom === 28
    beds.push({ center, tiles, altar })
  }
  return beds
}

type Bed = ReturnType<typeof planVeins>[number]

export function paintVein(ctx: CanvasRenderingContext2D, bed: Bed, ore: HTMLImageElement) {
  const { center, tiles, altar } = bed
  const at = project(center)
  // 每格保留暗色岩基，晶簇在中央最高，向兩端收小。兩塊地面畫布依座標取同一組變化。
  for (const tile of tiles) {
    const p = project(tile)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.scale(1, .5)
    const shade = ctx.createRadialGradient(0, 0, 12, 0, 0, 38)
    shade.addColorStop(0, '#130f1df0')
    shade.addColorStop(1, '#130f1d00')
    ctx.fillStyle = shade
    ctx.fillRect(-38, -38, 76, 76)
    ctx.restore()
  }
  if (altar) return
  lightPool(ctx, center, 82, '#9655d358')
  const crystals = tiles.map(tile => {
    const seed = Math.imul(tile.x + 7, 73856093) ^ Math.imul(tile.y + 3, 19349663)
    return { ...project(tile), width: 32 + (seed >>> 6) % 18, flip: seed & 1, drift: (seed >>> 3) % 9 - 4 }
  })
  crystals.push({ ...at, width: Math.min(84, 40 + tiles.length * 6), flip: tiles[0].x % 2, drift: 0 })
  for (const { x, y, width, flip, drift } of crystals.sort((a, b) => a.y - b.y)) {
    ctx.save()
    ctx.translate(x + drift, y)
    ctx.scale(flip ? -1 : 1, 1)
    ctx.drawImage(ore, -width / 2, -width * .55, width, width * .76)
    ctx.restore()
  }
}
