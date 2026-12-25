import type Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { Point } from '../core/map'
import { reducedFieldMotion } from './field-motion'
import { VIEW } from './iso'
import { panelLayout } from './theme'
import { isTravel, travelTexture, TravelTimeline } from './travel-fx'
import { paintTravel } from './travel-fx-paint'

const height = panelLayout.top
type Departure = { canvas: HTMLCanvasElement; at: Point }

function capture(source: HTMLCanvasElement, at: Point): Departure {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = Math.floor(source.height * height / VIEW.height)
  canvas.getContext('2d')!.drawImage(source, 0, 0)
  return { canvas, at }
}

/** Phaser 在 update 結束後才重畫。只在成功的那一幀保留舊世界，底欄仍照常更新。 */
export class TravelFxView {
  private readonly timeline = new TravelTimeline()
  private readonly layer = document.createElement('canvas')
  private readonly ctx = this.layer.getContext('2d')!
  private previous?: Departure
  private beforeFit?: Departure
  private origin?: Point
  private lastWidth = 0
  private lastHeight = 0
  private revealPending = false
  texture?: string

  constructor(private readonly scene: Phaser.Scene) {
    this.layer.className = 'game-travel-fx'
    this.layer.setAttribute('aria-hidden', 'true')
    Object.assign(this.layer.style, { position:'fixed', pointerEvents:'none' })
    scene.events.once('shutdown', () => this.clear())
    scene.events.once('destroy', () => this.clear())
  }

  private clear() {
    this.timeline.clear()
    this.previous = undefined
    this.texture = undefined
    this.layer.remove()
  }

  /** resize 會清空原生畫布。同一幀只有第一次縮放前仍有可用的舊畫面。 */
  beforeResize(pending: boolean) {
    if (this.origin && pending && !this.revealPending && !reducedFieldMotion()) {
      this.beforeFit = capture(this.scene.game.canvas, this.origin)
    }
    this.origin = undefined
  }

  /** 看見舊地圖時，第一次點擊只揭幕。鍵盤也可能在下一幀取事件前就完成傳送。 */
  consumeWorldClick(now: number, pending: boolean) {
    if (pending) {
      this.revealPending = true
      return true
    }
    if (!this.previous) return false
    this.timeline.reveal(now)
    this.previous = undefined
    this.ctx.clearRect(0, 0, this.layer.width, this.layer.height)
    return true
  }

  update(events: readonly GameEvent[], now: number, feet: Point) {
    const source = this.scene.game.canvas
    const camera = this.scene.cameras.main
    // 鏡頭已移到新座標。舊腳點由上一幀記下，與舊畫布完全對齊。
    const origin = this.origin
    const preserved = this.beforeFit
    this.beforeFit = undefined
    this.origin = { x: feet.x - camera.scrollX, y: feet.y - camera.scrollY }
    const resized = this.lastWidth !== source.width || this.lastHeight !== source.height
    this.lastWidth = source.width
    this.lastHeight = source.height
    for (const event of events) {
      if (event.type === 'player-died' || event.type === 'map-changed') this.clear()
      if (!isTravel(event)) continue
      this.clear()
      // 搭船只換位置，沒有傳送光效。
      if (event.type === 'boarded-boat') continue
      this.timeline.begin(event, now, reducedFieldMotion())
      if (this.revealPending) this.timeline.reveal(now)
      else if (this.timeline.sample(now)?.stage === 'depart') {
        this.previous = preserved ?? (origin && !resized ? capture(source, origin) : undefined)
        if (!this.previous) this.timeline.reveal(now)
      }
      this.texture = travelTexture(event.type === 'teleported' ? 'waystone' : 'recall')
      source.after(this.layer)
    }
    this.revealPending = false
    if (!this.texture) return
    const frame = this.timeline.sample(now)
    if (!frame) return this.clear()
    const { layer, ctx } = this
    const rect = source.getBoundingClientRect()
    Object.assign(layer.style, {
      left: rect.left + 'px', top: rect.top + 'px',
      width: rect.width + 'px', height: rect.height * height / VIEW.height + 'px',
    })
    if (resized || layer.width !== source.width || layer.height !== Math.floor(source.height * height / VIEW.height)) {
      layer.width = source.width
      layer.height = Math.floor(source.height * height / VIEW.height)
    }
    layer.dataset.stage = frame.stage
    layer.dataset.travel = frame.travel
    if (frame.stage === 'arrive') this.previous = undefined
    const point = this.previous?.at ?? { x: frame.at.x - camera.scrollX, y: frame.at.y - camera.scrollY }
    ctx.clearRect(0, 0, layer.width, layer.height)
    if (this.previous) ctx.drawImage(this.previous.canvas, 0, 0, layer.width, layer.height)
    ctx.save()
    ctx.scale(camera.zoomX, camera.zoomY)
    ctx.translate(point.x, point.y)
    paintTravel(ctx, frame, this.scene.textures.get(this.texture).getSourceImage() as HTMLImageElement)
    ctx.restore()
  }
}
