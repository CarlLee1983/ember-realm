import { terrainAt, type GameMap, type Tile } from '../core/map'
import { project, TILE } from './iso'
import type { LandscapeSection } from './landscape-layout'

const berths: Record<string, Tile[]> = {
  port: [{ x: 7, y: 22 }, { x: 23, y: 6 }],
  ferry: [{ x: 40, y: 7 }, { x: 18, y: 14 }],
  highlands: [{ x: 13, y: 54 }],
}
const sides = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const

export function moored(id: string, tile: Tile) {
  return !!berths[id]?.some(p => p.x === tile.x && p.y === tile.y)
}

/** 只在有空間的水面上留下波光。座標綁在實際水格，船體綁在各區的在地格。 */
export function waterAccent(map: GameMap, id: string, tile: Tile, local: Tile) {
  if (terrainAt(map, tile) !== 'water') return
  const n = Math.abs(Math.imul(tile.x + 71, 1664525) ^ Math.imul(tile.y + 29, 1013904223)) >>> 3
  if (n % 5 > 1) return
  const center = project(tile)
  const open = sides.every(([x, y]) => terrainAt(map, { x: tile.x + x, y: tile.y + y }) === 'water')
  if (!open && id === 'ferry') return
  for (const p of berths[id] ?? []) {
    const offset = project({ x: local.x - p.x, y: local.y - p.y })
    if (Math.abs(offset.x) <= 55 && offset.y >= -56 && offset.y <= 28) return
  }
  return open ? {
    x: center.x + (n >>> 6) % 23 - 11,
    y: center.y + (n >>> 12) % 9 - 4,
  } : center
}

export function landingSides(map: GameMap, tile: Tile) {
  return sides.filter(([dx, dy]) => terrainAt(map, { x: tile.x + dx, y: tile.y + dy }) === 'water')
}

export function isPier(map: GameMap, tile: Tile) {
  if (terrainAt(map, tile) !== 'road') return false
  if (landingSides(map, tile).length) return true
  // 兩條木棧道交會時，中心格只有對角線臨水。
  const at = (dx: number, dy: number) => terrainAt(map, { x: tile.x + dx, y: tile.y + dy })
  return sides.every(([x, y]) => at(x, y) === 'road')
    && [1, -1].some(x => at(x, -1) === 'water' || at(x, 1) === 'water')
}

/** 引燈港東側突堤的盡頭，船夫站的地方。 */
const isJetty = (x: number, y: number) => x >= 21 && y >= 10 && y <= 14

/** 木板連續取材，橋下與船底先投影到水面。只有朝向鏡頭的臨水側露出橫梁。 */
export function paintWaterfront(ctx: CanvasRenderingContext2D, map: GameMap, ground: LandscapeSection['ground'],
  image: (key: string) => HTMLImageElement) {
  const piers = ground.filter(({ id, terrain, tile, local: { x, y } }) => {
    // 船塢棧橋過了回燈塔入口再伸到礁岩。
    if (id === 'dock') return y === 17 && x >= -2 && x < 4 && terrain === (x > 0 ? 'stone' : 'water')
    if (id === 'port') return (y >= 21 && (terrain === 'stone' || terrain === 'road')) || (terrain === 'stone' && isJetty(x, y))
    return id === 'ferry' && terrain === 'road' && isPier(map, tile)
  })
  if (!piers.length) return
  const wood = image('terrain/pier-oak')
  const posts = image('props/mooring')
  const span = TILE.width / 2
  const anchors = []
  for (const { tile } of piers) {
    for (const [dx, dy] of landingSides(map, tile)) {
      const outward = dx + dy
      const edge = project({ x: tile.x + dx / 2, y: tile.y + dy / 2 })
      const width = dx ? -span : span
      if (outward > 0) {
        ctx.save()
        ctx.translate(edge.x, edge.y)
        ctx.transform(1, dx ? -.5 : .5, 0, 1, 0, 0)
        ctx.shadowColor = '#091512ce'
        ctx.shadowBlur = 5
        ctx.shadowOffsetY = 4
        ctx.drawImage(wood, 0, 0, wood.width, wood.height / 6, -span / 2, 0, span + .3, 7)
        ctx.shadowBlur = 0
        ctx.fillStyle = dx ? '#21130abe' : '#331b1193'
        ctx.fillRect(-span / 2, 0, span, 7)
        ctx.restore()
      }
      // 同一岸每隔兩格打樁，末端額外打樁。位置沿外側，不遮擋橋心。
      const along = dx ? tile.y : tile.x
      const end = terrainAt(map, { x: tile.x + Math.abs(dy), y: tile.y + Math.abs(dx) }) !== 'road'
      if (end || along % 2 === 0) anchors.push({
        x: edge.x + (end ? width * .29 : 0) + (dx - dy) * 2,
        y: edge.y + (end ? 4.5 : 0) + outward,
        cell: (tile.x * 13 + tile.y * 7 + dx + 5) % 4,
      })
    }
  }
  for (const { id, tile, local } of piers) {
    const { x, y } = project(tile)
    const east = local.x >= 36 || (id === 'port' && isJetty(local.x, local.y))
    const u = east ? tile.y : tile.x, v = east ? -tile.x : tile.y
    const w = wood.width / 4, h = wood.height / 3
    ctx.save()
    ctx.translate(x, y)
    ctx.transform(1, .5, -1, .5, 0, 0)
    if (east) ctx.rotate(Math.PI / 2)
    ctx.drawImage(wood, (u % 4) * w, ((v % 3 + 3) % 3) * h, w, h, -16.25, -16.25, 32.5, 32.5)
    ctx.restore()
  }
  ctx.save()
  ctx.shadowColor = '#130e09a8'
  ctx.shadowBlur = 3
  ctx.shadowOffsetX = 2
  ctx.shadowOffsetY = 3
  const w = posts.width / 2, h = posts.height / 2
  for (const { x, y, cell } of anchors) {
    ctx.drawImage(posts, (cell % 2) * w, (cell >> 1) * h, w, h, x - 10, y - 13, 20, 21)
  }
  ctx.restore()
}

export function paintSkiff(ctx: CanvasRenderingContext2D, tile: Tile, boat: HTMLImageElement) {
  const at = project(tile)
  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.shadowColor = '#061614dc'
  ctx.shadowOffsetX = 3
  ctx.shadowOffsetY = 4
  ctx.shadowBlur = 6
  ctx.drawImage(boat, -42, -53, 84, 72)
  ctx.restore()
}
