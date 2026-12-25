import type { Point } from '../core/map'
import type { Aim } from './actor-sprite'
import type { BattleFx, Delay } from './battle-fx'
import { arrowHitArt, flightArrowSize } from './flight-arrow'
import { reducedFieldMotion } from './field-motion'
import { hitArt } from './melee-fx'

export type Flight = 'arrow' | 'spell'
export const flightMs = 190
/** 玩家的箭每毫秒飛行的世界像素。 */
const arrowSpeed = 2

/** 起點與終點傳入胸口座標。拉弓格的手比胸口高 13px，朝敵人伸出。 */
export function bowString(from: Point, to: Point): Point {
  const dx = to.x - from.x
  return { x: from.x + Math.max(-14, Math.min(14, dx / 2)), y: from.y - 13 }
}

/** 玩家的箭等速飛行。貼身仍留幾幀看得見，最遠也不拖過下一箭。 */
export function arrowFlightMs(from: Point, to: Point): number {
  const distance = Math.hypot(to.x - from.x, to.y - from.y)
  return Math.round(Math.min(220, Math.max(60, distance / arrowSpeed)))
}

/** 箭尖向右，只有火球需要抵銷原圖的右上傾角。 */
export function flyProjectile(fx: BattleFx, from: Aim, to: Aim, kind: Flight, showHit: boolean, delay: number, player: boolean, impact: Delay = delay + flightMs, spellId?: string): void {
  const arrow = kind === 'arrow'
  const place = () => {
    const start = typeof from === 'function' ? from() : from
    const end = typeof to === 'function' ? to() : to
    const at = arrow && player ? bowString(start, end) : start
    const angle = Math.atan2(end.y - at.y, end.x - at.x) + (arrow || spellId ? 0 : Math.atan2(39, 44))
    return { at, to: end, angle }
  }
  let path = place()
  if (spellId) {
    fx.play('flight/' + spellId, path.at, 88, flightMs, {
      spell: spellId, projectile: true, to: path.to, angle: path.angle,
      delay, alpha: 1, player, place, until: impact,
    })
    return
  }
  fx.play(arrow ? 'illustrations/effects/arrow' : 'illustrations/effects/bolt', path.at, arrow ? flightArrowSize : 36, flightMs, {
    projectile: true, until: impact, arrow: arrow ? 'normal' : undefined, to: path.to, angle: path.angle, delay, alpha: 1, player, place: () => (path = place()),
  })
  if (showHit && arrow && player) {
    if (reducedFieldMotion()) return
    fx.play(arrowHitArt, path.to, 34, 140, { delay: impact, alpha: 1, player, place: () => ({ at: path.to, angle: path.angle }) })
  } else if (showHit) fx.play(hitArt, path.to, 28, 180, { delay: impact, alpha: 1, player, place: () => ({ at: path.to }) })
}
