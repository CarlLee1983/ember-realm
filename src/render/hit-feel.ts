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
  private push?: Point & { start: number }

  pause(now: number, ms = hitPauseMs) {
    this.pausedAt = now
    this.resumeAt = now + ms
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
    this.push = { start: now, x: dx * distance / length, y: dy * distance / length }
  }

  offset(now: number): Point {
    const age = this.push ? now - this.push.start : recoilMs
    if (!this.push || age >= recoilMs || reducedFieldMotion()) return { x: 0, y: 0 }
    const amount = age < recoilPeakMs ? age / recoilPeakMs : (recoilMs - age) / (recoilMs - recoilPeakMs)
    return { x: this.push.x * amount, y: this.push.y * amount }
  }

  clear() {
    this.pausedAt = this.resumeAt = -Infinity
    this.push = undefined
  }
}
