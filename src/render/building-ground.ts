/** 建築與物件腳下畫在地面上的部分：石座、光暈、接觸陰影與樹根草土。整張畫的地面畫一次，分塊的地面每塊重畫。 */
import type { Point, Tile } from '../core/map'
import { paintPlinth } from './hall-floor'
import { propLight } from './map-decor'
import { drawEmbeddedSprite } from './overland-details'

export type GroundPainter = (ctx: CanvasRenderingContext2D) => void

interface Footing {
  readonly id: string
  readonly path: string
  readonly center: Tile
  readonly at: Point
  readonly size: number
  readonly local: Tile
  readonly footprint: Tile[]
  /** 石座的取樣圖；有給才墊石座。 */
  readonly stone?: HTMLImageElement
  readonly footY: number
  readonly w: number
  /** 立在地上、要畫陰影；掛在牆上的不畫。 */
  readonly grounded: boolean
  readonly isFieldPoi: boolean
  readonly isOverlandTree: boolean
  readonly isDeepTree: boolean
  /** 山頭的大樹：樹根一定嵌草叢。 */
  readonly tree?: object
  readonly treeTone: 'meadow' | 'field' | 'summit'
  readonly groundDetails?: HTMLImageElement
}

export function buildingGround({ id, path, center, at, size, local, footprint, stone, footY, w, grounded, isFieldPoi, isOverlandTree, isDeepTree, tree, treeTone, groundDetails }: Footing): GroundPainter {
  return ctx => {
    if (stone) paintPlinth(ctx, footprint, stone, id)
    propLight(ctx, id, path, center, size)
    if (grounded) {
      if (isFieldPoi) {
        // 據點壓實土座＋左上 → 右下斜向投射影，讓帳篷／哨塔／營火像長在營地上
        ctx.save()
        ctx.translate(at.x + w * 0.14, footY + w * 0.05)
        ctx.scale(1, .40)
        const rCast = w * .56
        const cast = ctx.createRadialGradient(0, 0, 2, 0, 0, rCast)
        cast.addColorStop(0, 'rgba(18, 14, 10, 0.54)')
        cast.addColorStop(.60, 'rgba(20, 16, 11, 0.22)')
        cast.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = cast
        ctx.fillRect(-rCast, -rCast, rCast * 2, rCast * 2)
        ctx.restore()
        ctx.save()
        ctx.translate(at.x, footY + 2)
        ctx.scale(1, .46)
        const rPad = w * .50
        const pad = ctx.createRadialGradient(0, 0, 2, 0, 0, rPad)
        pad.addColorStop(0, 'rgba(116, 94, 58, 0.58)')
        pad.addColorStop(.65, 'rgba(92, 74, 46, 0.30)')
        pad.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = pad
        ctx.fillRect(-rPad, -rPad, rPad * 2, rPad * 2)
        ctx.restore()
        if (groundDetails && (path === 'props/tent' || path === 'props/tower')) {
          const pBiome = isDeepTree ? 'field' : 'meadow'
          drawEmbeddedSprite(ctx, groundDetails, 1, at.x - w * 0.26, footY + 4, {
            width: Math.max(22, w * 0.22), height: Math.max(16, w * 0.16), biome: pBiome, flip: true, alpha: 0.78, anchorY: 0.82, seed: local.x * 7 + local.y,
          })
        }
      } else if (isOverlandTree) {
        // 1. 左上 → 右下斜向樹蔭投影
        ctx.save()
        ctx.translate(at.x + w * 0.18, footY + w * 0.06)
        ctx.scale(1, .38)
        const rCast = w * .58
        const cast = ctx.createRadialGradient(0, 0, 2, 0, 0, rCast)
        cast.addColorStop(0, treeTone === 'meadow' ? 'rgba(20, 16, 10, 0.46)' : 'rgba(10, 14, 10, 0.56)')
        cast.addColorStop(.55, treeTone === 'meadow' ? 'rgba(24, 18, 12, 0.18)' : 'rgba(12, 16, 12, 0.24)')
        cast.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = cast
        ctx.fillRect(-rCast, -rCast, rCast * 2, rCast * 2)
        ctx.restore()
        // 2. 樹根草苔土床，消除樹幹與草地／山頭間的硬切邊
        ctx.save()
        ctx.translate(at.x, footY + 2)
        ctx.scale(1, .44)
        const rBed = w * .40
        const bed = ctx.createRadialGradient(0, 0, 1, 0, 0, rBed)
        bed.addColorStop(0, treeTone === 'meadow' ? 'rgba(72, 66, 36, 0.56)' : 'rgba(34, 38, 24, 0.64)')
        bed.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = bed
        ctx.fillRect(-rBed, -rBed, rBed * 2, rBed * 2)
        ctx.restore()
        // 3. 樹根左右兩側嵌入低對比苔草／蕨叢，包住裸露根尖
        if (groundDetails) {
          const tSeed = Math.abs(Math.imul(local.x + 23, 73856093) ^ Math.imul(local.y + 37, 19349663)) >>> 4
          const brushCell = treeTone === 'meadow' ? 0 : 4
          const embedBiome = treeTone === 'meadow' ? 'meadow' : 'field'
          drawEmbeddedSprite(ctx, groundDetails, brushCell, at.x - w * 0.14, footY + 2, {
            width: Math.max(22, w * 0.28), height: Math.max(16, w * 0.20), biome: embedBiome, flip: (tSeed & 1) === 1, alpha: 0.74, anchorY: 0.80, seed: tSeed,
          })
          if (tSeed % 2 === 0 || tree) {
            drawEmbeddedSprite(ctx, groundDetails, tSeed % 3 === 0 ? 1 : brushCell, at.x + w * 0.15, footY + 4, {
              width: Math.max(20, w * 0.24), height: Math.max(15, w * 0.18), biome: embedBiome, flip: (tSeed & 2) === 0, alpha: 0.72, anchorY: 0.80, seed: tSeed + 7,
            })
          }
        }
      } else {
        ctx.save()
        ctx.translate(at.x, footY + 1)
        ctx.scale(1, .4)
        const radius = w * .57
        const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
        shadow.addColorStop(0, '#180d09a6')
        shadow.addColorStop(.52, '#1a110e66')
        shadow.addColorStop(1, '#1a110e00')
        ctx.fillStyle = shadow
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
        ctx.restore()
      }
    }
  }
}
