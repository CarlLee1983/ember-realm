import type { GameMap, Point } from '../core/map'
import type { LandscapeSection } from './landscape-layout'
import { project } from './iso'

type Ground = LandscapeSection['ground']
const slopeStep = 6
const clamp = (x: number) => Math.max(0, Math.min(1, x))

// 左上方的光沿等角格的 +x 軸入射。坡度比高度重要，凹岸反向受光，壁腳另有遮蔽。
function bankLight(map: GameMap, x: number, y: number) {
  let sun = 0
  for (let dy = -3; dy <= 3; dy++) {
    const row = map.terrain[y + dy]
    if (!row) continue
    for (let dx = -3; dx <= 3; dx++) {
      const terrain = row[x + dx]
      if (terrain !== 'water' && terrain !== 'cliff') continue
      const d = dx * dx + dy * dy
      const falloff = clamp(1 - d / 14) ** 2
      sun += falloff * (terrain === 'water' ? -.045 * dx - .022 : .066 * dx - .042)
    }
  }
  return sun
}

/** 以世界像素取樣。核的半徑須連同插值餘量落在區塊的 60px 緩衝內。 */
export function slopeMask(map: GameMap, tiles: Ground, origin: Point, width: number, height: number) {
  const road = new Float32Array(width * height), light = new Float32Array(width * height)
  const cover = new Float32Array(road.length)
  for (const { tile, terrain, city } of tiles) {
    if (city || !['grass', 'ash', 'rubble', 'mud', 'road'].includes(terrain)) continue
    const center = project(tile)
    const cx = (center.x - origin.x) / slopeStep, cy = (center.y - origin.y) / slopeStep
    const rx = 48 / slopeStep, ry = rx / 2
    if (cx < -rx || cy < -ry || cx >= width + rx || cy >= height + ry) continue
    const sun = bankLight(map, tile.x, tile.y)
    for (let j = Math.max(0, Math.ceil(cy - ry)); j <= Math.min(height - 1, cy + ry); j++) {
      for (let i = Math.max(0, Math.ceil(cx - rx)); i <= Math.min(width - 1, cx + rx); i++) {
        const weight = Math.max(0, 1 - ((i - cx) / rx) ** 2 - ((j - cy) / ry) ** 2)
        const index = j * width + i
        cover[index] += weight * weight
        light[index] += sun * weight * weight
        if (terrain === 'road') road[index] += weight * weight
      }
    }
  }
  for (let k = 0; k < road.length; k++) {
    const fade = clamp((cover[k] - .48) * 2)
    if (!fade) {
      road[k] = light[k] = 0
      continue
    }
    const x = origin.x + (k % width) * slopeStep, y = origin.y + Math.floor(k / width) * slopeStep
    const chips = Math.sin(x * .139 + y * .37) * Math.cos(x * .09 - y * .19)
    const bend = Math.sin(x * .034 + Math.sin(y * .057)) * Math.sin(y * .088 - x * .017)
    const wear = clamp(road[k] * (.93 + .31 * bend + .21 * chips) - .08)
    road[k] = wear * fade
    // 多個尺度的褶皺沿等高線彎折，谷底道路較平緩，路肩微微隆起。
    const hill = Math.sin(y * .029 + x * .011 + Math.sin(x * .023 + y * .013))
    const ridge = Math.sin(y * .068 - x * .017 + hill * 2.8 + bend * .6)
    const roll = hill * .16 + ridge * .084 + bend * .054 + chips * .018
    const shade = light[k] / cover[k] + roll * (1 - .65 * wear) - .38 * wear * (1 - wear)
    light[k] = fade * Math.max(-.46, Math.min(.24, shade))
  }
  return { road, light }
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('無法建立坡面畫布')
  return ctx
}

/** 道路沿世界原點鋪上碎石原畫，只有遮罩和光照以低解析度計算。 */
export function paintSlopes(ctx: CanvasRenderingContext2D, map: GameMap, tiles: Ground,
  image: (key: string) => HTMLImageElement) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const cell of tiles) {
    if (cell.city) continue
    const { x, y } = project(cell.tile)
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  if (!Number.isFinite(left)) return
  const step = slopeStep
  const x = Math.floor((left - 48) / step) * step, y = Math.floor((top - 24) / step) * step
  const width = Math.ceil((right + 48 - x) / step) + 1, height = Math.ceil((bottom + 24 - y) / step) + 1
  const { road, light } = slopeMask(map, tiles, { x, y }, width, height)
  const mask = surface(width, height)
  const pixels = mask.createImageData(width, height)
  const w = width * step, h = height * step
  ctx.save()
  ctx.translate(x - step / 2, y - step / 2)
  ctx.imageSmoothingEnabled = true
  if (road.some(value => value > 0)) {
    for (let i = 0; i < road.length; i++) pixels.data[i * 4 + 3] = road[i] * 202
    mask.putImageData(pixels, 0, 0)
    const earth = surface(w, h)
    earth.drawImage(mask.canvas, 0, 0, w, h)
    earth.globalCompositeOperation = 'source-in'
    const source = image('terrain/riverbed')
    const pattern = earth.createPattern(source, 'repeat')!
    pattern.setTransform({ a: 416 / source.width, d: 208 / source.height, e: -x + step / 2, f: -y + step / 2 })
    earth.fillStyle = pattern
    earth.fillRect(0, 0, w, h)
    ctx.drawImage(earth.canvas, 0, 0)
    earth.canvas.width = earth.canvas.height = 1
  }
  for (let i = 0; i < light.length; i++) {
    const sun = light[i] > 0
    pixels.data[i * 4] = sun ? 255 : 16
    pixels.data[i * 4 + 1] = sun ? 218 : 19
    pixels.data[i * 4 + 2] = sun ? 137 : 32
    pixels.data[i * 4 + 3] = Math.abs(light[i]) * 255
  }
  mask.putImageData(pixels, 0, 0)
  ctx.drawImage(mask.canvas, 0, 0, w, h)
  ctx.restore()
  mask.canvas.width = mask.canvas.height = 1
}
