import { scaledInterval } from '../core/speed'

// 圖集、怪物與同伴使用的基準時鐘。玩家近戰依本次攻速拉長整套動作。
export const attackMs = 360
export const contactMs = 160
export const releaseMs = 145
/** 滿弓那一格的起點，見 full-frames.ts 的第 12 格。 */
const fullDrawMs = releaseMs - 40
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

/** 玩家放箭的時間。慢弓多拉一會，攻速快時縮回基準，不拖慢連射。 */
export function bowRelease(baseMs: number, attackSpeed: number) {
  return Math.round(Math.min(220, Math.max(releaseMs, scaledInterval(baseMs, attackSpeed - 100) * .22)))
}

/** 換算成圖集的基準時鐘。近戰整套拉長，弓箭只把多出的時間停在滿弓。 */
export function poseTime(elapsed: number, contactAt: number, kind: 'melee' | 'arrow' | 'spell' = 'melee') {
  if (kind === 'melee') return elapsed * contactMs / contactAt
  return elapsed < fullDrawMs ? elapsed : Math.max(fullDrawMs, elapsed - contactAt + releaseMs)
}
