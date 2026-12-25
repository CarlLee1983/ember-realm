import { terrainAt, type GameMap, type Tile } from '../core/map'
import type { LandscapeSection } from './landscape-layout'
import { floorTheme } from './floors'
import { project } from './iso'
import { fieldLandmarks } from '../data/field-map'

export const fieldGroundDetailsKey = 'props/field-ground-details'
export const wastesRelicsKey = 'props/wastes-relics'

export type EmbedBiome = 'meadow' | 'field' | 'wastes' | 'wastes-bone'

const biomeStyle: Readonly<Record<EmbedBiome, {
  readonly glaze: string
  readonly bed: string
  readonly overlap: string
  readonly shadow: string
}>> = {
  meadow: {
    glaze: 'rgba(104, 96, 48, 0.24)',
    bed: 'rgba(84, 72, 38, 0.42)',
    overlap: 'rgba(98, 92, 46, 0.36)',
    shadow: 'rgba(26, 22, 12, 0.34)',
  },
  field: {
    glaze: 'rgba(38, 52, 38, 0.32)',
    bed: 'rgba(36, 40, 26, 0.48)',
    overlap: 'rgba(54, 58, 36, 0.40)',
    shadow: 'rgba(14, 18, 12, 0.40)',
  },
  wastes: {
    glaze: 'rgba(118, 82, 52, 0.36)',
    bed: 'rgba(98, 68, 44, 0.46)',
    overlap: 'rgba(110, 76, 48, 0.44)',
    shadow: 'rgba(28, 18, 12, 0.38)',
  },
  'wastes-bone': {
    glaze: 'rgba(124, 84, 50, 0.44)',
    bed: 'rgba(96, 66, 42, 0.56)',
    overlap: 'rgba(114, 78, 48, 0.52)',
    shadow: 'rgba(26, 16, 10, 0.42)',
  },
}

const tintedAtlasCache = new WeakMap<HTMLImageElement, Partial<Record<EmbedBiome, HTMLCanvasElement>>>()

/**
 * 預先對整張 3×2 圖集做一次「區域色溫釉層 + 每列底緣 18% 羽化淡出」並快取於 WeakMap。
 * 在無 DOM 環境（Vitest mock）下安全回退原圖，確保測試相容且不影響串流效能。
 */
function embeddedAtlas(atlas: HTMLImageElement, biome: EmbedBiome): HTMLImageElement | HTMLCanvasElement {
  if (typeof document === 'undefined' || !document.createElement) return atlas
  let perBiome = tintedAtlasCache.get(atlas)
  if (!perBiome) {
    perBiome = {}
    tintedAtlasCache.set(atlas, perBiome)
  }
  const cached = perBiome[biome]
  if (cached) return cached

  const w = atlas.width || 1536
  const h = atlas.height || 768
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const tctx = canvas.getContext('2d')
  if (!tctx) return atlas

  tctx.drawImage(atlas, 0, 0, w, h)

  // 套用當地地表色溫釉層，統一與底圖的明度及色相
  tctx.save()
  tctx.globalCompositeOperation = 'source-atop'
  tctx.fillStyle = biomeStyle[biome].glaze
  tctx.fillRect(0, 0, w, h)
  tctx.restore()

  // 對兩列各自的底緣（下 24%..0%）做柔和羽化透明淡出，模擬物件半埋進泥土／灰燼
  const rowH = h / 2
  tctx.save()
  tctx.globalCompositeOperation = 'destination-out'
  for (let row = 0; row < 2; row++) {
    const ry = row * rowH
    const g = tctx.createLinearGradient(0, ry + rowH * 0.72, 0, ry + rowH * 0.94)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.65, 'rgba(0,0,0,0.34)')
    g.addColorStop(1, 'rgba(0,0,0,0.72)')
    tctx.fillStyle = g
    tctx.fillRect(0, ry + rowH * 0.72, w, rowH * 0.28)
  }
  tctx.restore()

  perBiome[biome] = canvas
  return canvas
}

function hash2(x: number, y: number, salt = 0): number {
  return Math.abs(Math.imul(x + 43 + salt * 19, 73856093) ^ Math.imul(y + 67 + salt * 29, 19349663)) >>> 4
}

function groundHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  inner: string,
  outer: string,
  composite: GlobalCompositeOperation = 'source-over',
  scaleY = 0.52,
) {
  ctx.save()
  ctx.globalCompositeOperation = composite
  ctx.translate(x, y)
  ctx.scale(1, scaleY)
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, radius)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
  ctx.restore()
}

export interface EmbedSpriteOptions {
  readonly width: number
  readonly height: number
  readonly biome: EmbedBiome
  readonly flip?: boolean
  readonly alpha?: number
  readonly anchorY?: number
  readonly seed?: number
}

/**
 * 融合合成繪製單格圖集物件：
 * 1. 左上 → 右下斜向投射影（對齊岩崖主光）
 * 2. 羽化土床（Ground Bed）
 * 3. 區域著色＋底緣羽化物件
 * 4. 地表回蓋筆觸（草灰／塵土反包物件底緣）
 */
export function drawEmbeddedSprite(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  cell: number,
  x: number,
  y: number,
  opts: EmbedSpriteOptions,
) {
  const { width, height, biome, flip = false, alpha = 1, anchorY = 0.80, seed = 0 } = opts
  const style = biomeStyle[biome]
  const transparent = 'rgba(0,0,0,0)'

  // 1. 左上 → 右下斜向投射影
  groundHalo(ctx, x + width * 0.14, y + height * 0.04, width * 0.52, style.shadow, transparent, 'source-over', 0.42)
  // 2. 寬幅羽化土床，軟化周邊地表過渡
  groundHalo(ctx, x, y + 1, width * 0.62, style.bed, transparent, 'source-over', 0.48)

  // 3. 繪製預著色＋底緣羽化的單格物件
  const src = embeddedAtlas(atlas, biome)
  const sw = (atlas.width || 1536) / 3
  const sh = (atlas.height || 768) / 2
  const sx = (cell % 3) * sw
  const sy = Math.floor(cell / 3) * sh
  ctx.save()
  ctx.translate(x, y)
  if (flip) ctx.scale(-1, 1)
  ctx.globalAlpha = alpha
  ctx.drawImage(src, sx, sy, sw, sh, -width / 2, -height * anchorY, width, height)
  ctx.restore()

  // 4. 地表回蓋筆觸：模擬草皮／灰燼從底緣反過來吃進物件下部
  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * width * 0.22 + (((seed >>> (i * 3)) % 7) - 3)
    const oy = ((seed >>> (i * 2 + 1)) % 3) - 1
    groundHalo(ctx, x + ox, y + oy, width * (0.20 + (i === 1 ? 0.08 : 0)), style.overlap, transparent, 'source-over', 0.36)
  }
}

function nearPortal(map: GameMap, tile: Tile, minDist = 2.4): boolean {
  return map.portals.some(p => Math.hypot(p.at.x - tile.x, p.at.y - tile.y) < minDist)
}

function nearTerrain(map: GameMap, tile: Tile, target: string, radius = 1): boolean {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx === 0 && dy === 0) continue
      if (terrainAt(map, { x: tile.x + dx, y: tile.y + dy }) === target) return true
    }
  }
  return false
}

const trampledSites = fieldLandmarks.flatMap(({ trampled }) => trampled ?? [])

/** 地標建物佔住的格子不鋪林蔭底毯。 */
function isLandmarkTile(lx: number, ly: number): boolean {
  return fieldLandmarks.some(({ props }) => props.some(p => lx >= p.x && lx < p.x + p.size && ly >= p.y && ly < p.y + p.size))
}

/** 連續世界座標微生態場（回傳約 [-1, 1]），讓花坡與暗灌木跨格連成大片有機斑塊。 */
function biomeField(lx: number, ly: number, phase = 0): number {
  const a = Math.sin(lx * 0.24 + ly * 0.17 + phase)
  const b = Math.cos(lx * 0.13 - ly * 0.27 + phase * 1.7 + a * 0.55)
  const c = Math.sin(lx * 0.41 + ly * 0.31 - phase * 0.9) * 0.35
  return (a * 0.45 + b * 0.45 + c) / 1.25
}

function countNeighborTerrain(map: GameMap, tile: Tile, target: string): number {
  let count = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue
      if (terrainAt(map, { x: tile.x + dx, y: tile.y + dy }) === target) count++
    }
  }
  return count
}

function paintTinyDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  if (typeof ctx.arc === 'function') {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

/** 繪製野外（近野外＋野外深處）大面積微生態塗裝、林海底毯、地形依附聚落、界標、柔和車轍與首領巢穴。 */
export function paintFieldDetails(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  tiles: LandscapeSection['ground'],
  deepStart: number,
  details?: HTMLImageElement,
) {
  const fieldCells = tiles.filter(c => c.id === 'field')
  if (!fieldCells.length) return
  const lairs = map.bossSpawns.filter(spawn => spawn.id === 'near-field-boss' || spawn.id === 'deep-field-boss')

  // 第 0 層：大面積微生態斑塊（林海底毯、陽光花坡、暗灌木荒地、據點踩踏土場、路肩過渡）
  ctx.save()
  for (const { tile, local, terrain } of fieldCells) {
    const at = project(tile)
    const isDeep = local.y >= deepStart
    const seed = hash2(local.x, local.y, 17)

    // 連續林蔭底毯（將多格樹群融合成一片連續林海，保持柔和層次避免樹淡出時留下黑斑）
    if (terrain === 'building' && !isLandmarkTile(local.x, local.y)) {
      groundHalo(ctx, at.x, at.y + 2, 62, isDeep ? 'rgba(14, 22, 14, 0.24)' : 'rgba(22, 32, 16, 0.20)', 'rgba(0,0,0,0)', 'source-over', 0.50)
      groundHalo(ctx, at.x + 8, at.y + 6, 46, 'rgba(38, 34, 20, 0.14)', 'rgba(0,0,0,0)', 'source-over', 0.46)
      continue
    }

    if (terrain !== 'grass') continue

    const adjBuildingCount = countNeighborTerrain(map, tile, 'building')
    const adjCliff = nearTerrain(map, tile, 'cliff', 1)
    const adjWater = nearTerrain(map, tile, 'water', 1)
    const adjRoad = nearTerrain(map, tile, 'road', 1)

    // 樹林邊緣連續林蔭底色與落葉苔床
    if (adjBuildingCount >= 2) {
      groundHalo(ctx, at.x, at.y + 2, 50, isDeep ? 'rgba(16, 24, 15, 0.22)' : 'rgba(24, 34, 18, 0.16)', 'rgba(0,0,0,0)', 'source-over', 0.50)
      for (let i = 0; i < 4; i++) {
        const s = hash2(local.x * 7 + i, local.y * 11 + i, 61)
        const lx = at.x + ((s % 42) - 21)
        const ly = at.y + (((s >>> 5) % 18) - 9)
        ctx.fillStyle = i % 2 === 0 ? 'rgba(66, 52, 28, 0.30)' : 'rgba(38, 44, 22, 0.28)'
        ctx.fillRect(lx, ly, 2.2, 1.3)
      }
    }

    // 自然路肩暈染（柔和土霧過渡，弱化道路與草地切邊）
    if (adjRoad) {
      groundHalo(ctx, at.x, at.y, 44, isDeep ? 'rgba(86, 70, 44, 0.24)' : 'rgba(116, 98, 62, 0.22)', 'rgba(0,0,0,0)', 'source-over', 0.50)
    }

    // 獵營與舊哨塔踩踏土場
    for (const poi of trampledSites) {
      const d = Math.hypot(local.x - poi.x, local.y - poi.y)
      if (d <= 2.6) {
        const fade = Math.max(0.18, 1 - d / 2.8)
        groundHalo(ctx, at.x, at.y + 1, 56, `rgba(112, 92, 58, ${(0.34 * fade).toFixed(2)})`, 'rgba(112, 92, 58, 0)', 'source-over', 0.50)
        if (d < 1.9 && seed % 2 === 0) {
          for (let i = 0; i < 3; i++) {
            const s = hash2(local.x * 5 + i, local.y * 9 + i, 79)
            ctx.fillStyle = i === 0 ? 'rgba(136, 118, 88, 0.36)' : 'rgba(56, 44, 30, 0.30)'
            ctx.fillRect(at.x + ((s % 34) - 17), at.y + (((s >>> 5) % 14) - 7), 2.0, 1.4)
          }
        }
      }
    }

    // 近野外陽光野花草坡（呼應說話之島西側花坡，直接融入草皮筆觸）
    if (!isDeep && !adjCliff && !adjWater && !adjRoad && adjBuildingCount <= 1) {
      const meadowScore = biomeField(local.x, local.y, 0.6)
      if (meadowScore > 0.24) {
        const intensity = Math.min(1, (meadowScore - 0.24) / 0.55)
        groundHalo(ctx, at.x, at.y, 56, `rgba(154, 150, 72, ${(0.16 * intensity).toFixed(2)})`, 'rgba(154, 150, 72, 0)', 'source-over', 0.52)
        const count = 3 + Math.floor(intensity * 5)
        for (let i = 0; i < count; i++) {
          const s = hash2(local.x * 13 + i, local.y * 7 + i, 103)
          const fx = at.x + ((s % 46) - 23)
          const fy = at.y + (((s >>> 6) % 20) - 10)
          const r = 1.0 + ((s >>> 11) % 9) * 0.1
          const color = i % 3 === 0 ? 'rgba(182, 156, 198, 0.62)' : i % 3 === 1 ? 'rgba(229, 220, 184, 0.64)' : 'rgba(216, 188, 102, 0.60)'
          paintTinyDot(ctx, fx, fy + 0.9, r * 1.15, 'rgba(34, 42, 20, 0.36)')
          paintTinyDot(ctx, fx, fy, r, color)
        }
      }
    }

    // 野外深處暗灌木荒地（呼應說話之島妖魔瞭望塔大片暗橄欖褐低叢）
    if (isDeep && !adjWater && !adjRoad) {
      const scrubScore = biomeField(local.x, local.y, 2.3)
      if (scrubScore > 0.14) {
        const intensity = Math.min(1, (scrubScore - 0.14) / 0.55)
        groundHalo(ctx, at.x, at.y, 62, `rgba(34, 38, 22, ${(0.22 * intensity).toFixed(2)})`, 'rgba(34, 38, 22, 0)', 'source-over', 0.52)
        groundHalo(ctx, at.x + 6, at.y - 2, 48, `rgba(68, 54, 34, ${(0.18 * intensity).toFixed(2)})`, 'rgba(68, 54, 34, 0)', 'source-over', 0.48)
        const tufts = 4 + Math.floor(intensity * 5)
        for (let i = 0; i < tufts; i++) {
          const s = hash2(local.x * 11 + i, local.y * 13 + i, 131)
          const tx = at.x + ((s % 48) - 24)
          const ty = at.y + (((s >>> 6) % 22) - 11)
          ctx.fillStyle = i % 3 === 0 ? 'rgba(28, 35, 22, 0.52)' : i % 3 === 1 ? 'rgba(46, 52, 30, 0.48)' : 'rgba(74, 65, 41, 0.42)'
          ctx.fillRect(tx - 2, ty, 4.2 + ((s >>> 10) % 3), 1.8)
          ctx.fillStyle = 'rgba(18, 22, 14, 0.34)'
          ctx.fillRect(tx - 1, ty + 1.4, 3.6, 1.0)
        }
      }
    }
  }
  ctx.restore()

  ctx.save()
  for (const { tile, local, terrain } of fieldCells) {
    const at = project(tile)
    const seed = hash2(local.x, local.y, 11)
    const isDeep = local.y >= deepStart
    const biome: EmbedBiome = isDeep ? 'field' : 'meadow'

    // 1. 道路柔和雙車轍與碎礫，淡化直角轉折的格狀感
    if (terrain === 'road') {
      const ew = terrainAt(map, { x: tile.x + 1, y: tile.y }) === 'road'
        || terrainAt(map, { x: tile.x - 1, y: tile.y }) === 'road'
      const ns = terrainAt(map, { x: tile.x, y: tile.y + 1 }) === 'road'
        || terrainAt(map, { x: tile.x, y: tile.y - 1 }) === 'road'
      ctx.save()
      ctx.translate(at.x, at.y)
      ctx.strokeStyle = isDeep ? 'rgba(34, 24, 16, 0.24)' : 'rgba(58, 42, 26, 0.19)'
      ctx.lineWidth = 2.0
      if (ns && !ew) {
        for (const off of [-6, 6]) {
          ctx.beginPath()
          ctx.moveTo(off + 14, -7)
          ctx.lineTo(off - 14, 7)
          ctx.stroke()
        }
      } else if (ew && !ns) {
        for (const off of [-5, 5]) {
          ctx.beginPath()
          ctx.moveTo(-14, off - 7)
          ctx.lineTo(14, off + 7)
          ctx.stroke()
        }
      }
      if (seed % 4 === 0) {
        for (let i = 0; i < 2; i++) {
          const s = hash2(local.x + i * 3, local.y + i * 5, 41)
          ctx.fillStyle = i === 0 ? 'rgba(132, 120, 102, 0.34)' : 'rgba(64, 52, 38, 0.32)'
          ctx.fillRect((s % 30) - 15, ((s >>> 5) % 14) - 7, 2.0, 1.3)
        }
      }
      ctx.restore()
      continue
    }

    if (terrain !== 'grass') continue

    // 2. 近野外 ↔ 野外深處主幹道兩側界標（動態跟隨實際道路邊緣）
    if (local.y === deepStart) {
      const roadRight = terrainAt(map, { x: tile.x + 1, y: tile.y }) === 'road'
      const roadLeft = terrainAt(map, { x: tile.x - 1, y: tile.y }) === 'road'
      if (roadRight || roadLeft) {
        groundHalo(ctx, at.x, at.y - 2, 36, 'rgba(232, 138, 48, 0.18)', 'rgba(232, 138, 48, 0)', 'screen')
        if (details) {
          drawEmbeddedSprite(ctx, details, roadRight ? 3 : 5, at.x, at.y + 4, {
            width: 40, height: 30, biome, flip: roadLeft, alpha: 0.90, anchorY: 0.84, seed,
          })
        }
        continue
      }
    }

    // 3. 首領領域敘事（以柔和焦土／苔土層次為主，外緣僅點綴極少融合物件避免搶焦點）
    for (const { id, at: lair } of lairs) {
      const dist = Math.hypot(tile.x - lair.x, tile.y - lair.y)
      if (tile.x === lair.x && tile.y === lair.y) {
        if (id === 'near-field-boss') {
          groundHalo(ctx, at.x, at.y, 104, 'rgba(28, 19, 13, 0.56)', 'rgba(28, 19, 13, 0)')
          groundHalo(ctx, at.x, at.y, 72, 'rgba(176, 102, 40, 0.18)', 'rgba(176, 102, 40, 0)', 'screen')
          ctx.save()
          ctx.translate(at.x, at.y)
          ctx.scale(1, .5)
          ctx.strokeStyle = 'rgba(24, 15, 10, 0.36)'
          ctx.lineWidth = 1.8
          for (let a = 0; a < 7; a++) {
            const ang = a * (Math.PI * 2 / 7) + .3
            ctx.beginPath()
            ctx.moveTo(Math.cos(ang) * 18, Math.sin(ang) * 18)
            ctx.lineTo(Math.cos(ang + .12) * 52, Math.sin(ang + .12) * 52)
            ctx.stroke()
          }
          ctx.restore()
        } else {
          groundHalo(ctx, at.x, at.y, 108, 'rgba(18, 22, 24, 0.54)', 'rgba(18, 22, 24, 0)')
          groundHalo(ctx, at.x, at.y, 74, 'rgba(142, 168, 204, 0.14)', 'rgba(142, 168, 204, 0)', 'screen')
        }
      } else if (details && dist > 1.5 && dist < 2.9 && (seed % 9 === 0)) {
        const cell = id === 'near-field-boss' ? 5 : 1
        drawEmbeddedSprite(ctx, details, cell, at.x, at.y + 2, {
          width: 30, height: 22, biome, flip: (seed & 1) === 1, alpha: 0.70, seed,
        })
      }
    }

    if (nearPortal(map, tile, 2.5)) continue

    const adjBuilding = nearTerrain(map, tile, 'building', 1)
    const adjCliff = nearTerrain(map, tile, 'cliff', 1)
    const adjWater = nearTerrain(map, tile, 'water', 1)
    const adjRoad = nearTerrain(map, tile, 'road', 1)
    const anchored = adjBuilding || adjCliff || adjWater

    // 4. 野外深處靠近樹林或崖邊疊加柔和林蔭暗斑
    if (isDeep && (adjBuilding || adjCliff)) {
      groundHalo(ctx, at.x, at.y, 50, 'rgba(10, 18, 14, 0.36)', 'rgba(10, 18, 14, 0)')
    }

    if (!details) continue

    const ox = ((seed >>> 4) % 15) - 7
    const oy = ((seed >>> 9) % 7) - 3

    const roll = seed % 100
    // 6. 地形依附聚落（緊貼樹根／崖腳／池畔）：成組出現苔石、倒木、蕨草與極少根部殘樁
    if (anchored) {
      if (roll >= (isDeep ? 30 : 26)) continue
      let cell: number
      let size: number
      if (adjBuilding && roll < 7 && !adjWater && !adjRoad) {
        cell = 2; size = 34 + (seed % 10) // 樹林邊緣倒木
      } else if (adjBuilding && isDeep && roll < 12) {
        cell = 5; size = 28 + (seed % 8)  // 僅限深林樹緣的根部殘樁
      } else if (adjCliff || adjWater) {
        cell = roll % 2 === 0 ? 1 : (isDeep ? 4 : 0)
        size = 24 + (seed % 10)
      } else {
        cell = isDeep ? 4 : (roll % 3 === 0 ? 1 : 0)
        size = 26 + (seed % 10)
      }
      drawEmbeddedSprite(ctx, details, cell, at.x + ox, at.y + oy + 2, {
        width: size, height: size * 0.72, biome, flip: (seed & 1) === 1, alpha: isDeep ? 0.76 : 0.78, seed,
      })
      continue
    }

    // 7. 開闊草地回歸大氣留白（僅 ~5% 極柔和低矮草叢／蕨草，絕不放孤立樹樁或木樁）
    if (adjRoad || roll >= 5) continue
    const cell = isDeep ? 4 : 0
    const size = 24 + (seed % 8)
    drawEmbeddedSprite(ctx, details, cell, at.x + ox, at.y + oy + 1, {
      width: size, height: size * 0.68, biome, flip: (seed & 1) === 1, alpha: isDeep ? 0.60 : 0.62, seed,
    })
  }
  ctx.restore()
}

/** 繪製鏽蝕荒原碎石強化、溫潤道路石轍、依附殘骸聚落與鏽冠蜥王巢穴。 */
export function paintWastesDetails(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  tiles: LandscapeSection['ground'],
  relics?: HTMLImageElement,
) {
  const wastesCells = tiles.filter(c => floorTheme(c.id) === 'wastes')
  if (!wastesCells.length) return
  const lair = map.bossSpawns.find(spawn => spawn.id === 'wastes-boss')?.at

  ctx.save()
  for (const { tile, local, terrain } of wastesCells) {
    const at = project(tile)
    const seed = hash2(local.x, local.y, 23)

    // 1. 強化 rubble 碎石帶層次，暖褐融入灰燼地並於內部依附融合瓦礫／玄武岩
    if (terrain === 'rubble') {
      groundHalo(ctx, at.x, at.y, 38, 'rgba(62, 49, 39, 0.46)', 'rgba(62, 49, 39, 0)')
      for (let i = 0; i < 6; i++) {
        const s = hash2(local.x * 5 + i, local.y * 9 + i, 53)
        const rx = at.x + ((s % 36) - 18)
        const ry = at.y + (((s >>> 5) % 18) - 9)
        const w = 1.8 + ((s >>> 10) % 3.2)
        const h = 1.2 + ((s >>> 12) % 2.0)
        ctx.fillStyle = 'rgba(26, 18, 13, 0.40)'
        ctx.fillRect(rx, ry + .8, w, h)
        ctx.fillStyle = i % 3 === 0 ? '#796552' : i % 3 === 1 ? '#615143' : '#734f38'
        ctx.fillRect(rx, ry, w, h)
      }
      if (relics && !nearPortal(map, tile, 2.5) && seed % 7 === 0) {
        drawEmbeddedSprite(ctx, relics, seed % 2 === 0 ? 3 : 4, at.x, at.y + 2, {
          width: 28 + (seed % 10), height: 20 + (seed % 8), biome: 'wastes', flip: (seed & 1) === 1, alpha: 0.78, seed,
        })
      }
      continue
    }

    // 2. 荒原主幹道：溫潤石轍，清楚引導動線
    if (terrain === 'road') {
      const ew = terrainAt(map, { x: tile.x + 1, y: tile.y }) === 'road'
        || terrainAt(map, { x: tile.x - 1, y: tile.y }) === 'road'
      const ns = terrainAt(map, { x: tile.x, y: tile.y + 1 }) === 'road'
        || terrainAt(map, { x: tile.x, y: tile.y - 1 }) === 'road'
      groundHalo(ctx, at.x, at.y, 32, 'rgba(148, 122, 92, 0.12)', 'rgba(148, 122, 92, 0)', 'screen')
      ctx.save()
      ctx.translate(at.x, at.y)
      ctx.strokeStyle = 'rgba(34, 24, 18, 0.28)'
      ctx.lineWidth = 2.2
      if (ns && !ew) {
        for (const off of [-6, 6]) {
          ctx.beginPath()
          ctx.moveTo(off + 14, -7)
          ctx.lineTo(off - 14, 7)
          ctx.stroke()
        }
      } else if (ew && !ns) {
        for (const off of [-5, 5]) {
          ctx.beginPath()
          ctx.moveTo(-14, off - 7)
          ctx.lineTo(14, off + 7)
          ctx.stroke()
        }
      }
      ctx.restore()
      continue
    }

    if (terrain !== 'ash') continue

    // 3. 鏽冠蜥王的巢穴 — 焦褐熔渣環＋高融合度埋入白骨
    const [dx, dy] = lair ? [tile.x - lair.x, tile.y - lair.y] : [Infinity, Infinity]
    const distBoss = Math.hypot(dx, dy)
    if (distBoss === 0) {
      groundHalo(ctx, at.x, at.y, 114, 'rgba(26, 16, 11, 0.68)', 'rgba(26, 16, 11, 0)')
      groundHalo(ctx, at.x, at.y, 82, 'rgba(192, 84, 34, 0.22)', 'rgba(192, 84, 34, 0)', 'screen')
      ctx.save()
      ctx.translate(at.x, at.y)
      ctx.scale(1, .52)
      ctx.strokeStyle = 'rgba(30, 16, 10, 0.44)'
      ctx.lineWidth = 2.2
      for (let a = 0; a < 8; a++) {
        const ang = a * (Math.PI * 2 / 8) + .2
        ctx.beginPath()
        ctx.moveTo(Math.cos(ang) * 20, Math.sin(ang) * 20)
        ctx.lineTo(Math.cos(ang - .15) * 62, Math.sin(ang - .15) * 62)
        ctx.stroke()
      }
      ctx.restore()
    } else if (relics && distBoss > 1.3 && distBoss < 3.4) {
      const isBoneSpot = (dx === -1 && dy === -2) || (dx === 2 && dy === 0)
      if (isBoneSpot) {
        drawEmbeddedSprite(ctx, relics, 5, at.x, at.y + 3, {
          width: 44, height: 30, biome: 'wastes-bone', flip: dx > 0, alpha: 0.84, seed,
        })
        continue
      }
      if (seed % 5 === 0) {
        drawEmbeddedSprite(ctx, relics, 4, at.x, at.y + 3, {
          width: 28, height: 20, biome: 'wastes', flip: (seed & 1) === 1, alpha: 0.76, seed,
        })
        continue
      }
    }

    if (nearPortal(map, tile, 2.6)) continue

    const adjRoad = nearTerrain(map, tile, 'road', 1)
    const adjPit = nearTerrain(map, tile, 'pit', 1)
    const adjRuin = nearTerrain(map, tile, 'ruin', 1)
    const adjRubble = nearTerrain(map, tile, 'rubble', 1)

    // 4. 道路兩側僅於轉折或大間距（每 ~14 格）放置 1 處深埋灰燼底座的鏽鐵火盆路標
    if (relics && adjRoad && !adjPit && !adjRuin && (local.x + local.y) % 14 === 5 && seed % 2 === 0) {
      groundHalo(ctx, at.x, at.y - 6, 40, 'rgba(232, 128, 44, 0.24)', 'rgba(232, 128, 44, 0)', 'screen')
      drawEmbeddedSprite(ctx, relics, 2, at.x, at.y + 3, {
        width: 42, height: 36, biome: 'wastes', alpha: 0.90, anchorY: 0.86, seed,
      })
      continue
    }

    if (!relics || adjRoad) continue

    const roll = seed % 100
    const ox = ((seed >>> 4) % 13) - 6
    const oy = ((seed >>> 9) % 7) - 3

    // 5. 依附聚落（緊鄰碎石帶／斷牆／深坑）：埋入玄武岩與瓦礫堆
    if (adjRuin || adjPit || adjRubble) {
      if (roll >= 16) continue
      const cell = roll < 8 ? 3 : 4
      const size = 26 + (seed % 10)
      drawEmbeddedSprite(ctx, relics, cell, at.x + ox, at.y + oy + 2, {
        width: size, height: size * 0.72, biome: 'wastes', flip: (seed & 1) === 1, alpha: 0.78, seed,
      })
      continue
    }

    // 6. 開闊灰燼地大幅收斂（僅 ~2.5% 半埋齒輪／斷車架），保持荒原大氣與怪物高對比
    if (roll >= 3) continue
    const cell = roll === 0 ? 0 : 1
    const size = 38 + (seed % 10)
    drawEmbeddedSprite(ctx, relics, cell, at.x + ox, at.y + oy + 3, {
      width: size, height: size * 0.72, biome: 'wastes', flip: (seed & 1) === 1, alpha: 0.78, seed,
    })
  }
  ctx.restore()
}

/** 疊加在 paintPitDepth / paintPit 之上：消除 wastes 深坑死黑貼紙感，補暖灰褐塵霧與融合坑緣碎石。 */
export function paintWastesPitAccents(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  tiles: LandscapeSection['ground'],
  relics?: HTMLImageElement,
) {
  const pits = tiles.filter(c => floorTheme(c.id) === 'wastes' && c.terrain === 'pit')
  if (!pits.length) return

  ctx.save()
  for (const { tile } of pits) {
    const at = project(tile)
    groundHalo(ctx, at.x, at.y + 1, 36, 'rgba(66, 50, 39, 0.48)', 'rgba(28, 20, 16, 0)', 'source-over', 0.52)
  }

  for (const { tile, local } of pits) {
    const at = project(tile)
    const northOpen = terrainAt(map, { x: tile.x, y: tile.y - 1 }) !== 'pit'
    const westOpen = terrainAt(map, { x: tile.x - 1, y: tile.y }) !== 'pit'
    if (northOpen) {
      ctx.strokeStyle = 'rgba(146, 118, 90, 0.34)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(at.x, at.y - 15)
      ctx.lineTo(at.x + 28, at.y - 1)
      ctx.stroke()
    }
    if (westOpen) {
      ctx.strokeStyle = 'rgba(170, 138, 106, 0.38)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(at.x - 28, at.y - 1)
      ctx.lineTo(at.x, at.y - 15)
      ctx.stroke()
    }
    if (relics && hash2(local.x, local.y, 71) % 3 === 0) {
      const edge = northOpen ? { x: at.x + 12, y: at.y - 12 } : { x: at.x - 14, y: at.y - 10 }
      drawEmbeddedSprite(ctx, relics, (local.x + local.y) % 2 === 0 ? 3 : 4, edge.x, edge.y, {
        width: 24, height: 17, biome: 'wastes', flip: (local.x & 1) === 1, alpha: 0.78, anchorY: 0.78, seed: local.x * 7 + local.y,
      })
    }
  }
  ctx.restore()
}

/**
 * 為開放地圖上的地城拱門（field → dungeon）與礦坑的兩個洞口（wastes → mine）烘焙寬幅融合土坡裙腳
 * 與左上 → 右下斜向投射影，讓入口真正像長在地形裡而非貼圖浮於路面。
 */
export function paintEntranceApron(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  portals: GameMap['portals'],
  assets?: { readonly fieldDetails?: HTMLImageElement; readonly wastesRelics?: HTMLImageElement },
) {
  const seen = new Set<string>()
  for (const portal of portals) {
    if (portal.to !== 'dungeon' && portal.to !== 'mine') continue
    const adjacentLeft = portals.some(o => o.to === portal.to && o.at.y === portal.at.y && o.at.x === portal.at.x - 1)
    if (adjacentLeft) continue
    const key = `${portal.to}:${portal.at.x},${portal.at.y}`
    if (seen.has(key)) continue
    seen.add(key)

    // 排除據點城門（安全區內為城門，不畫野外土坡）
    const isCity = map.safeZone.some(r => portal.at.x >= r.x && portal.at.x < r.x + r.width && portal.at.y >= r.y && portal.at.y < r.y + r.height)
    if (isCity) continue

    const adjacentRight = portals.some(o => o.to === portal.to && o.at.y === portal.at.y && o.at.x === portal.at.x + 1)
    const gate = project({ x: portal.at.x + (adjacentRight ? 0.5 : 0), y: portal.at.y })
    const isMine = portal.to === 'mine'

    // 1. 右下方寬幅斜向山丘陰影
    groundHalo(ctx, gate.x + 18, gate.y + 8, 76, isMine ? 'rgba(20, 13, 10, 0.56)' : 'rgba(14, 18, 12, 0.50)', 'rgba(0,0,0,0)', 'source-over', 0.44)
    // 2. 寬幅地基過渡土裙（草苔土／焦褐灰燼）
    groundHalo(ctx, gate.x, gate.y + 2, 86, isMine ? 'rgba(96, 66, 44, 0.68)' : 'rgba(72, 68, 38, 0.56)', 'rgba(0,0,0,0)', 'source-over', 0.48)
    // 3. 入口前石階／礦渣碎石鋪墊
    groundHalo(ctx, gate.x + 4, gate.y + 8, 48, isMine ? 'rgba(72, 50, 36, 0.62)' : 'rgba(84, 74, 54, 0.48)', 'rgba(0,0,0,0)', 'source-over', 0.42)

    ctx.save()
    for (let i = 0; i < 10; i++) {
      const s = hash2(portal.at.x * 7 + i, portal.at.y * 13 + i, isMine ? 83 : 97)
      const px = gate.x + ((s % 96) - 48)
      const py = gate.y + (((s >>> 6) % 28) - 10)
      const w = 2.4 + ((s >>> 10) % 4)
      const h = 1.4 + ((s >>> 12) % 2.4)
      ctx.fillStyle = isMine ? 'rgba(28, 18, 12, 0.46)' : 'rgba(22, 20, 12, 0.40)'
      ctx.fillRect(px, py + 1, w, h)
      ctx.fillStyle = isMine ? (i % 2 === 0 ? '#6e523d' : '#4a3a2f') : (i % 2 === 0 ? '#6c684a' : '#4e5236')
      ctx.fillRect(px, py, w, h)
    }
    ctx.restore()

    // 4. 在兩翼底座融合半埋岩石／苔石草叢，讓坑口與拱門真正長出地面
    if (isMine && assets?.wastesRelics) {
      drawEmbeddedSprite(ctx, assets.wastesRelics, 4, gate.x - 42, gate.y + 2, {
        width: 30, height: 22, biome: 'wastes', flip: true, alpha: 0.86, seed: 31,
      })
      drawEmbeddedSprite(ctx, assets.wastesRelics, 3, gate.x + 40, gate.y + 4, {
        width: 28, height: 20, biome: 'wastes', alpha: 0.84, seed: 57,
      })
    } else if (!isMine && assets?.fieldDetails) {
      drawEmbeddedSprite(ctx, assets.fieldDetails, 1, gate.x - 42, gate.y + 2, {
        width: 28, height: 21, biome: 'field', flip: true, alpha: 0.84, seed: 19,
      })
      drawEmbeddedSprite(ctx, assets.fieldDetails, 4, gate.x + 42, gate.y + 4, {
        width: 30, height: 22, biome: 'field', alpha: 0.82, seed: 43,
      })
    }
  }
}
