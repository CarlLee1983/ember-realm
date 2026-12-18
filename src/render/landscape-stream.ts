import type { Point } from '../core/map'
import { VIEW } from './iso'

/** 核心區塊的左上世界像素。四邊各多烤兩像素，讓相鄰紋理的取樣區重疊。 */
export type Chunk = Point
export const span = 512, bleed = 2, density = 1.5
export const edge = span + bleed * 2
export const pixels = edge * density

/** 同步準備可見範圍及可能跨塊的前景。其餘外圈每幀只烤一張，優先靠近行進方向。 */
export class LandscapeStream {
  private readonly live = new Map<string, () => void>()
  private previous?: Point
  private window = ''
  private pending = 0
  private created = 0
  private released = 0
  private peakBuildMs = 0

  constructor(private readonly load: (chunk: Chunk) => () => void) {}

  update(scroll: Point) {
    const left = Math.floor(scroll.x / span), right = Math.ceil((scroll.x + VIEW.width) / span)
    const top = Math.floor(scroll.y / span), bottom = Math.ceil((scroll.y + VIEW.height) / span)
    const area = `${left}:${top}:${right}:${bottom}`
    const last = this.previous ?? scroll
    this.previous = scroll
    if (this.window === area && !this.pending) return
    this.window = area
    const wanted = new Set<string>()
    const fresh = []
    for (let j = top - 1; j <= bottom; j++) {
      for (let i = left - 1; i <= right; i++) {
        const key = `${i},${j}`
        wanted.add(key)
        if (this.live.has(key)) continue
        const x = i * span, y = j * span
        const dx = x + span / 2 - scroll.x - VIEW.width / 2
        const dy = y + span / 2 - scroll.y - VIEW.height / 2
        // 最大塔樓 192 × 192，腳點在圖高的 .84。門牌也可能越過邊緣。
        const urgent = Math.abs(dx) < (VIEW.width + span) / 2 + 128 && Math.abs(dy) < (VIEW.height + span) / 2 + 192
        const distance = Math.hypot(dx - Math.sign(scroll.x - last.x) * 160, dy - Math.sign(scroll.y - last.y) * 160)
        fresh.push({ key, x, y, urgent, distance })
      }
    }
    for (const [key, dispose] of this.live) {
      if (wanted.has(key)) continue
      dispose()
      this.live.delete(key)
      this.released++
    }
    fresh.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.distance - b.distance)
    for (const [index, { key, x, y, urgent }] of fresh.entries()) {
      if (!urgent && index > 0) break
      const start = performance.now()
      this.live.set(key, this.load({ x, y }))
      this.peakBuildMs = Math.max(this.peakBuildMs, performance.now() - start)
      this.created++
    }
    this.pending = wanted.size - this.live.size
  }

  stats() {
    return {
      chunks: this.live.size, pending: this.pending, pixels: this.live.size * pixels * pixels,
      created: this.created, released: this.released, peakBuildMs: this.peakBuildMs,
    }
  }

  destroy() {
    for (const dispose of this.live.values()) dispose()
    this.released += this.live.size
    this.live.clear()
    this.pending = 0
    this.window = ''
  }
}
