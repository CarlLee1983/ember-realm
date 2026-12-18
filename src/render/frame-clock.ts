import { scaledInterval } from '../core/speed'

// 圖集、怪物與同伴使用的基準時鐘。玩家近戰依本次攻速拉長整套動作。
export const attackMs = 360
export const contactMs = 160
export const releaseMs = 145
export const maxFrameMs = 100

/** 保留每幀的小數餘量，僅以整毫秒排程及取樣，避免截止時間和經過時間的浮點誤差相差一幀。 */
export class SceneClock {
  private elapsed = 0

  advance(step: number) {
    this.elapsed += step
    return Math.floor(this.elapsed)
  }
}

export function meleeContact(baseMs: number, attackSpeed: number) {
  const interval = scaledInterval(baseMs, attackSpeed - 100)
  return Math.round(contactMs * Math.min(2, Math.max(1, interval / 500)))
}

export function poseTime(elapsed: number, contactAt: number) {
  return contactAt === releaseMs ? elapsed : elapsed * contactMs / contactAt
}
