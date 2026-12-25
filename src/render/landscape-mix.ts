import type Phaser from 'phaser'
import type { World } from '../core/world'
import { overlaps, type Point, terrainAt, type GameMap } from '../core/map'
import { project, TILE } from './iso'
import { sceneryRegions } from './landscape-layout'
import { deepStart, groundBounds, paintMosaic } from './map-decor'
import { bleed, density, edge, pixels, span, type Chunk } from './landscape-stream'

type Region = ReturnType<typeof sceneryRegions>[number]

/** 據點矩形蓋住這張野外圖的一部分。 */
function covers(world: World, town: Region, wild: Region) {
  return !!world.maps[town.id].settlement && !world.maps[wild.id].settlement && overlaps(town, wild)
}

/** 量到各區外緣的帶符號格距。四格長的新路取兩岸的漸層，世界外側仍有最近的地景。 */
export function landscapeMix(world: World, at: Point) {
  const x = at.y / TILE.height + at.x / TILE.width + .5
  const y = at.y / TILE.height - at.x / TILE.width + .5
  const weights: Record<string, number> = {}
  let nearest = Infinity
  const regions = sceneryRegions(world)
  const signed = (r: Region) => Math.max(r.x - x, x - r.x - r.width, r.y - y, y - r.y - r.height)
  for (const r of regions) {
    // 被據點蓋住的那一塊不算野外的範圍，否則據點裡會混進野外的地景。
    const d = Math.max(signed(r), ...regions.filter(town => covers(world, town, r)).map(town => -signed(town)))
    nearest = Math.min(nearest, d)
    weights[r.id] = d
  }
  let total = 0
  for (const id in weights) {
    const t = Math.max(0, 1 - (weights[id] - nearest) / 5)
    weights[id] = t * t * (3 - 2 * t)
    total += weights[id]
  }
  for (const id in weights) weights[id] /= total
  const field = sceneryRegions(world).find(r => r.id === 'field')!
  const meadow = Math.min(1, Math.max(0, .5 + (field.y + deepStart + .5 - y) / 5))
  weights.meadow = weights.field * meadow
  weights.field *= 1 - meadow
  return { weights, nearest, tile: { x: Math.floor(x), y: Math.floor(y) } }
}

// 色票只記錄各區比例。原畫保留完整解析度，色票中心與世界格線對齊並超出畫布一圈。
const step = 16, samples = span / step + 3

export function canvasContext(size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('無法建立地面畫布')
  return ctx
}

export class LandscapePaint {
  private readonly buffer = canvasContext(pixels)
  private readonly mask = canvasContext(samples)
  private readonly alpha = this.mask.createImageData(samples, samples)
  private readonly dusk = this.mask.createImageData(samples, samples)

  constructor(private readonly world: World, private readonly scene: Phaser.Scene) {}

  paint(ctx: CanvasRenderingContext2D, chunk: Chunk, map: GameMap) {
    const ratios = []
    for (let j = -1; j <= span / step + 1; j++) {
      for (let i = -1; i <= span / step + 1; i++) {
        const { weights, nearest, tile } = landscapeMix(this.world, { x: chunk.x + i * step, y: chunk.y + j * step })
        const index = ratios.length * 4
        const shade = terrainAt(map, tile) === 'road' ? 0 : Math.min(1, Math.max(0, nearest / 6))
        this.dusk.data[index] = 12
        this.dusk.data[index + 1] = 13
        this.dusk.data[index + 2] = 19
        this.dusk.data[index + 3] = Math.round(178 * shade)
        ratios.push(weights)
      }
    }
    const total = new Float32Array(samples * samples)
    let first = true
    for (const id in ratios[0]) {
      if (!ratios.some(w => w[id] > 0)) continue
      const region = sceneryRegions(this.world).find(r => r.id === (id === 'meadow' ? 'field' : id))!
      const map = { ...this.world.maps[region.id], height: region.height }
      const origin = project(region), bounds = groundBounds(map)
      const x = chunk.x - bleed - origin.x - bounds.left, y = chunk.y - bleed - origin.y - bounds.top
      const target = first ? ctx : this.buffer
      if (!first) target.clearRect(0, 0, pixels, pixels)
      target.save()
      target.scale(density, density)
      target.translate(-x, -y)
      paintMosaic(this.scene, target, map, id, { x, y, size: edge })
      if (id === 'highlands') {
        target.fillStyle = '#c8832c17'
        target.fillRect(x, y, edge, edge)
      } else if (id === 'field') {
        // 野外深處微冷幽蔭色罩，與陽光草坡（meadow）在混色帶自然過渡
        target.fillStyle = 'rgba(18, 30, 26, 0.14)'
        target.fillRect(x, y, edge, edge)
      }
      target.restore()
      // 依序疊色，各層透明度為該區佔目前累計權重的比例。
      for (let i = 0; i < ratios.length; i++) {
        const w = ratios[i][id]
        total[i] += w
        this.alpha.data[i * 4 + 3] = total[i] ? Math.round(255 * w / total[i]) : 0
      }
      if (first) {
        first = false
        continue
      }
      target.save()
      target.globalCompositeOperation = 'destination-in'
      this.overlay(target, this.alpha)
      target.restore()
      ctx.drawImage(target.canvas, 0, 0)
    }
  }

  private overlay(ctx: CanvasRenderingContext2D, data: ImageData) {
    this.mask.putImageData(data, 0, 0)
    const offset = (bleed - 1.5 * step) * density, size = samples * step * density
    ctx.drawImage(this.mask.canvas, offset, offset, size, size)
  }

  /** 先將原畫取樣邊緣的半透明像素覆在土色上，再替外圍岩脊補上暮色。 */
  finish(ctx: CanvasRenderingContext2D, exterior: boolean) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#42382a'
    ctx.fillRect(0, 0, pixels, pixels)
    ctx.restore()
    if (exterior) this.overlay(ctx, this.dusk)
  }

  destroy() {
    for (const { canvas } of [this.buffer, this.mask]) canvas.width = canvas.height = 1
  }
}
