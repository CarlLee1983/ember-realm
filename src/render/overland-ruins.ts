import type Phaser from 'phaser'
import { isWalkable, terrainAt, type GameMap, type Terrain, type Tile } from '../core/map'
import type { LandscapeSection } from './landscape-layout'
import { drawEmbeddedSprite } from './overland-details'
import { floorTheme } from './floors'
import { project } from './iso'

export const wastesRuinMasonryKey = 'props/wastes-ruin-masonry'

export function isOverlandRuinWall(id: string, terrain: Terrain | undefined): boolean {
  return floorTheme(id) === 'wastes' && terrain === 'ruin'
}

function hash2(x: number, y: number, salt = 0): number {
  return Math.abs(Math.imul(x + 37 + salt * 17, 73856093) ^ Math.imul(y + 53 + salt * 31, 19349663)) >>> 4
}

/**
 * 計算實體地圖上 4-bit 鄰接遮罩：
 * 1=北(y-1)、2=東(x+1)、4=南(y+1)、8=西(x-1)
 * 查實體地圖可確保跨分塊串流邊界的牆面結果完全一致。
 */
export function wastesRuinMask(map: GameMap, tile: Tile): number {
  return (
    (terrainAt(map, { x: tile.x, y: tile.y - 1 }) === 'ruin' ? 1 : 0) |
    (terrainAt(map, { x: tile.x + 1, y: tile.y }) === 'ruin' ? 2 : 0) |
    (terrainAt(map, { x: tile.x, y: tile.y + 1 }) === 'ruin' ? 4 : 0) |
    (terrainAt(map, { x: tile.x - 1, y: tile.y }) === 'ruin' ? 8 : 0)
  )
}

export interface WastesRuinProfile {
  readonly height: number
  readonly variant: number
  /** 若需於孤立斷牆／端點附掛 wastes-relics 圖集格（非相鄰），回傳 0..5；否則 undefined。 */
  readonly relicCell?: number
}

/** 依鄰接拓撲與在地座標產生半埋風化低矮高度（18..32px），擺脫現代方塊感。 */
export function wastesRuinProfile(local: Tile, mask: number): WastesRuinProfile {
  const h = hash2(local.x, local.y, 3)
  const degree = ((mask & 1) ? 1 : 0) + ((mask & 2) ? 1 : 0) + ((mask & 4) ? 1 : 0) + ((mask & 8) ? 1 : 0)
  const corner = degree >= 2 && (mask !== 5 && mask !== 10)
  const variant = h % 4
  const height = corner
    ? 26 + (h >>> 3) % 7   // 轉角／T 字：26..32
    : degree === 0
      ? 18 + (h >>> 3) % 7 // 孤立殘墩：18..24
      : degree === 1
        ? 18 + (h >>> 3) % 7 // 斷口端點：18..24
        : 20 + (h >>> 3) % 7 // 直線牆段：20..26

  let relicCell: number | undefined
  if (degree <= 1 && ((h >>> 7) % 3 === 0)) {
    relicCell = [0, 3, 4][(h >>> 9) % 3]
  }
  return { height, variant, relicCell }
}

function sourceOf(scene: Phaser.Scene, key: string): HTMLImageElement | undefined {
  if (!scene.textures?.exists?.(key)) return undefined
  return scene.textures.get(key).getSourceImage() as HTMLImageElement | undefined
}

/** 沿單條外緣產生不規則侵蝕折線，打破筆直的 2:1 幾何方盒輪廓。 */
function erodedLine(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  seed: number,
  erode: boolean,
  dip: number,
) {
  if (!erode) {
    ctx.lineTo(bx, by)
    return
  }
  const steps = 6
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    const s = hash2(seed + i * 11, i * 29 + Math.round(ax + ay), 7)
    const notch = Math.sin(t * Math.PI) * (0.6 + ((s % 100) / 100) * dip)
    const jitterX = ((s >>> 5) % 3) - 1
    ctx.lineTo(ax + (bx - ax) * t + jitterX * 0.4, ay + (by - ay) * t + notch)
  }
  ctx.lineTo(bx, by)
}

/**
 * 繪製並快取鏽蝕荒原連續風化斷牆（單格 64×(height+32)，3× 密度）。
 * 外緣使用確定性侵蝕折線、暖灰褐荒原釉層、覆塵頂面與灰燼融底；相鄰方向保持平齊零內縫。
 */
export function wastesRuinTexture(scene: Phaser.Scene, mask: number, height: number, variant: number): string {
  const key = `wastes-ruin-v2-${mask}-${height}-${variant}`
  if (scene.textures.exists(key)) return key

  const density = 3
  const canvasHeight = height + 32
  const surface = scene.textures.createCanvas(key, 64 * density, canvasHeight * density)!
  const ctx = surface.getContext()
  const masonry = sourceOf(scene, wastesRuinMasonryKey)
  const fallback = masonry ?? sourceOf(scene, 'terrain/stone-1')
  const hasNorth = (mask & 1) !== 0
  const hasEast = (mask & 2) !== 0
  const hasSouth = (mask & 4) !== 0
  const hasWest = (mask & 8) !== 0
  const baseSeed = variant * 31 + mask * 17

  ctx.save()
  ctx.scale(density, density)

  // 左右兩面牆體：side=-1 左亮面（暖塵受光），side=1 右暗面（焦棕背光）
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(32, 32)
    ctx.transform(side, -.5, 0, 1, 0, 0)

    const outerExposed = side < 0 ? !hasWest : !hasEast
    const frontExposed = side < 0 ? !hasSouth : !hasEast
    // 僅對外露上緣建立侵蝕剪裁，避免鄰接牆之間出現缺縫
    ctx.beginPath()
    ctx.moveTo(0, 0)
    erodedLine(ctx, 0, 0, 32, 0, baseSeed + (side < 0 ? 3 : 9), outerExposed || frontExposed, 2.8)
    ctx.lineTo(32, height)
    ctx.lineTo(0, height)
    ctx.closePath()
    ctx.clip()

    ctx.fillStyle = '#33251c'
    ctx.fillRect(0, 0, 32, height)

    if (fallback) {
      const sw = fallback.width || 512
      const sh = fallback.height || 512
      const cropW = masonry ? sw * .46 : sw * .52
      const cropH = masonry ? Math.min(sh, sh * Math.max(.32, height / 70)) : sh * .65
      const maxX = Math.max(1, sw - cropW)
      const maxY = Math.max(1, sh - cropH)
      const sx = ((variant * 137 + (side > 0 ? 193 : 29)) % Math.floor(maxX))
      const sy = ((variant * 97 + (side > 0 ? 53 : 11)) % Math.floor(maxY))
      ctx.drawImage(fallback, sx, sy, cropW, cropH, 0, 0, 32, height)
    }

    // 荒原暖塵赭褐左亮面／深焦棕右暗面釉層
    ctx.fillStyle = side < 0 ? 'rgba(116, 78, 46, 0.34)' : 'rgba(42, 28, 22, 0.50)'
    ctx.fillRect(0, 0, 32, height)

    // 裂隙與鏽蝕滲痕
    const seed = variant * 29 + (side > 0 ? 17 : 5) + mask * 7
    ctx.fillStyle = 'rgba(26, 17, 13, 0.42)'
    const crackX = 5 + (seed % 19)
    ctx.fillRect(crackX, 3, 1.2, Math.min(height - 6, 8 + (seed % 10)))
    ctx.fillStyle = 'rgba(128, 62, 30, 0.24)'
    ctx.fillRect((seed * 3) % 24 + 2, 1, 2.8, Math.min(height - 4, 11))

    // 頂部暖暗壓影
    const topShade = ctx.createLinearGradient(0, 0, 0, 6)
    topShade.addColorStop(0, 'rgba(20, 14, 10, 0.52)')
    topShade.addColorStop(1, 'rgba(20, 14, 10, 0)')
    ctx.fillStyle = topShade
    ctx.fillRect(0, 0, 32, 6)

    // 牆腳暖灰褐灰燼融入漸層（不再用死黑直底線）
    const foot = ctx.createLinearGradient(0, Math.max(0, height - 10), 0, height)
    foot.addColorStop(0, 'rgba(92, 66, 44, 0)')
    foot.addColorStop(.58, 'rgba(92, 66, 44, 0.46)')
    foot.addColorStop(1, 'rgba(92, 66, 44, 0.85)')
    ctx.fillStyle = foot
    ctx.fillRect(0, Math.max(0, height - 10), 32, Math.min(10, height))

    // 最底緣做極柔和羽化，讓牆體像從荒原土灰裡長出
    if (typeof ctx.globalCompositeOperation === 'string') {
      ctx.save()
      ctx.globalCompositeOperation = 'destination-out'
      const baseFade = ctx.createLinearGradient(0, Math.max(0, height - 3), 0, height)
      baseFade.addColorStop(0, 'rgba(0,0,0,0)')
      baseFade.addColorStop(1, 'rgba(0,0,0,0.52)')
      ctx.fillStyle = baseFade
      ctx.fillRect(0, Math.max(0, height - 3), 32, 3)
      ctx.restore()
    }

    ctx.restore()
  }

  // 牆頂：以不規則侵蝕折線建立外露邊，相鄰邊維持平齊接續
  ctx.beginPath()
  ctx.moveTo(0, 16)
  erodedLine(ctx, 0, 16, 32, 0, baseSeed + 13, !hasWest, 2.6)
  erodedLine(ctx, 32, 0, 64, 16, baseSeed + 23, !hasNorth, 2.4)
  erodedLine(ctx, 64, 16, 32, 32, baseSeed + 37, !hasEast, 2.6)
  erodedLine(ctx, 32, 32, 0, 16, baseSeed + 41, !hasSouth, 2.8)
  ctx.closePath()
  ctx.fillStyle = '#4a382b'
  ctx.fill()

  ctx.save()
  ctx.clip()
  if (fallback) {
    const sw = fallback.width || 512
    const sh = fallback.height || 512
    const sx = (variant * 83) % Math.max(1, sw - 200)
    const sy = (variant * 61) % Math.max(1, sh - 120)
    ctx.globalAlpha = .58
    ctx.drawImage(fallback, sx, sy, Math.min(200, sw), Math.min(120, sh), 0, 0, 64, 32)
    ctx.globalAlpha = 1
  }
  // 荒原暖褐覆塵層，降低牆頂與地面的明度落差
  ctx.fillStyle = 'rgba(116, 84, 54, 0.34)'
  ctx.fillRect(0, 0, 64, 32)

  // 不規則積灰與碎磚斑塊
  for (let i = 0; i < 8; i++) {
    const s = hash2(variant * 13 + i, mask + i * 7, 9)
    ctx.fillStyle = i % 2 === 0 ? 'rgba(132, 98, 66, 0.28)' : 'rgba(34, 24, 18, 0.26)'
    ctx.fillRect(8 + (s % 46), 4 + ((s >>> 5) % 22), 3 + (s % 6), 2 + ((s >>> 3) % 3))
  }
  ctx.restore()

  // 柔和暖土微高光（僅在外露緣，不再用生硬灰白直線描框）
  const rim = (ax: number, ay: number, bx: number, by: number, color: string) => {
    ctx.strokeStyle = color
    ctx.lineWidth = 1.0
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
  if (!hasWest) rim(1.5, 16, 32, 1.5, 'rgba(196, 158, 114, 0.24)')
  if (!hasSouth) rim(1.5, 16, 32, 30.5, 'rgba(182, 142, 102, 0.22)')
  if (!hasEast) rim(32, 30.5, 62.5, 16, 'rgba(28, 20, 14, 0.34)')

  ctx.restore()
  surface.refresh()
  return key
}

const cardinal = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** 在地面畫布上烘焙鏽蝕荒原斷牆腳的斜向投影、寬幅暖灰燼積沙與融合瓦礫堆。 */
export function paintOverlandRuinFoot(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  tiles: LandscapeSection['ground'],
  relics?: HTMLImageElement,
) {
  const nearRuin: LandscapeSection['ground'] = []
  for (const cell of tiles) {
    if (floorTheme(cell.id) !== 'wastes' || cell.terrain === 'ruin' || !isWalkable(map, cell.tile)) continue
    const adj = cardinal.filter(([dx, dy]) => terrainAt(map, { x: cell.tile.x + dx, y: cell.tile.y + dy }) === 'ruin')
    if (adj.length) nearRuin.push(cell)
  }
  if (!nearRuin.length) return

  ctx.save()
  for (const cell of nearRuin) {
    const at = project(cell.tile)
    const seed = hash2(cell.local.x, cell.local.y, 19)

    for (const [dx, dy] of cardinal) {
      if (terrainAt(map, { x: cell.tile.x + dx, y: cell.tile.y + dy }) !== 'ruin') continue
      const edge = project({ x: cell.tile.x + dx * .48, y: cell.tile.y + dy * .48 })
      // 暖灰燼積沙裙腳（消除牆體直底線與灰燼地的斷層）
      ctx.save()
      ctx.translate(edge.x, edge.y + 1)
      ctx.scale(1, .50)
      const sand = ctx.createRadialGradient(0, 0, 2, 0, 0, 42)
      sand.addColorStop(0, 'rgba(98, 70, 46, 0.56)')
      sand.addColorStop(.55, 'rgba(92, 66, 44, 0.26)')
      sand.addColorStop(1, 'rgba(92, 66, 44, 0)')
      ctx.fillStyle = sand
      ctx.fillRect(-42, -42, 84, 84)
      ctx.restore()

      // 左上 → 右下斜向投射陰影（東／南側鄰格較深）
      const castX = edge.x + (dx < 0 || dy < 0 ? 10 : 3)
      const castY = edge.y + (dx < 0 || dy < 0 ? 5 : 2)
      ctx.save()
      ctx.translate(castX, castY)
      ctx.scale(1, .48)
      const ao = ctx.createRadialGradient(0, 0, 2, 0, 0, 34)
      ao.addColorStop(0, dx < 0 || dy < 0 ? 'rgba(26, 17, 12, 0.52)' : 'rgba(26, 17, 12, 0.36)')
      ao.addColorStop(1, 'rgba(26, 17, 12, 0)')
      ctx.fillStyle = ao
      ctx.fillRect(-34, -34, 68, 68)
      ctx.restore()
    }

    // 細碎暖褐磚屑
    for (let i = 0; i < 6; i++) {
      const s = hash2(cell.local.x * 7 + i, cell.local.y * 11 + i, 29)
      const rx = at.x + ((s % 40) - 20)
      const ry = at.y + (((s >>> 6) % 20) - 10)
      const w = 1.6 + ((s >>> 11) % 3)
      const h = 1.1 + ((s >>> 13) % 2)
      ctx.fillStyle = 'rgba(26, 18, 12, 0.42)'
      ctx.fillRect(rx, ry + .8, w, h)
      ctx.fillStyle = i % 3 === 0 ? '#795138' : '#6a5645'
      ctx.fillRect(rx, ry, w, h)
    }

    // 透過融合管線貼上半埋瓦礫堆（cell 3），避開主幹道
    if (relics && cell.terrain !== 'road' && seed % 5 === 0) {
      const w = 28 + (seed % 12)
      drawEmbeddedSprite(ctx, relics, 3, at.x + ((seed >>> 5) % 13) - 6, at.y + ((seed >>> 9) % 7) - 3, {
        width: w, height: w * .70, biome: 'wastes', flip: (seed & 1) === 1, alpha: 0.80, seed,
      })
    }
  }
  ctx.restore()
}
