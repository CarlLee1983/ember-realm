import type { Point } from '../core/map'
import { reducedFieldMotion } from './field-motion'

export const hitPauseMs = 60
export const lethalPauseMs = 80
const recoilPeakMs = 40
const recoilMs = 160
export const recoilPx = 6
export const bossRecoilPx = 3

/** 單一角色的頓挫與後仰。只影響姿勢取樣和圖像偏移，不碰場景時鐘與腳點。 */
export class HitFeel {
  private pausedAt = -Infinity
  private resumeAt = -Infinity
  private push?: { start: number; from: Point; peak: Point }

  pause(now: number, ms: number) {
    this.pausedAt = now
    this.resumeAt = now + ms
  }

  /** 頓挫中延長到從原起點算 ms；已結束的不重開。 */
  extend(now: number, ms: number) {
    if (now < this.resumeAt) this.resumeAt = Math.max(this.resumeAt, this.pausedAt + ms)
  }

  /** 起點那一幀照常取樣，接觸格先畫出來才停住。 */
  frozen(now: number) {
    return now > this.pausedAt && now < this.resumeAt && !reducedFieldMotion()
  }

  /** 沿 from 到 to 的螢幕方向推出 distance 像素。 */
  recoil(now: number, from: Point, to: Point, distance: number) {
    const dx = to.x - from.x, dy = to.y - from.y
    const length = Math.hypot(dx, dy)
    if (!length) return
    // 從目前偏移接上，連續命中不跳回原點。
    this.push = { start: now, from: this.offset(now), peak: { x: dx * distance / length, y: dy * distance / length } }
  }

  offset(now: number): Point {
    const age = this.push ? now - this.push.start : recoilMs
    if (!this.push || age >= recoilMs || reducedFieldMotion()) return { x: 0, y: 0 }
    const { from, peak } = this.push
    if (age < recoilPeakMs) {
      const t = age / recoilPeakMs
      return { x: from.x + (peak.x - from.x) * t, y: from.y + (peak.y - from.y) * t }
    }
    const rest = (recoilMs - age) / (recoilMs - recoilPeakMs)
    return { x: peak.x * rest, y: peak.y * rest }
  }

  clear() {
    this.pausedAt = this.resumeAt = -Infinity
    this.push = undefined
  }
}
