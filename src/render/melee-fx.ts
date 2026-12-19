import type { GameEvent } from '../core/events'
import type { Point } from '../core/map'
import type { BattleFx } from './battle-fx'
import { minHitHalfWidth } from './actor-bounds'

export type Slash = 'steel' | 'knell'
export const hitArt = 'illustrations/effects/hit'

export function showHit(event: Extract<GameEvent, { type: 'attack' }>) {
  return event.hit && event.target.kind !== 'monster'
}

// 同一近戰格在等角畫面上可能相距 32、36 或 64 像素。長劍接觸格從腳點延伸約 38 像素。
// 橫向打首領時，撞擊點放在靠近出手者的一側。隔格範圍技仍在原目標處結算。
export function bladeContact(
  from: Point, to: Point, halfWidth: number, limitReach = false,
  correct?: (offset: Point) => Point | undefined,
): Point {
  const dx = to.x - from.x, dy = to.y - from.y
  const distance = Math.hypot(dx,dy)
  // 出手後走遠也不讓單體斬擊飛出劍端。
  if (limitReach && distance > 38) return { x: from.x + dx * 38 / distance, y: from.y + dy * 38 / distance }
  // 小型怪的選取容差比身體更寬，先瞄準軀幹。中心和側面都可能有透明缺口。
  const lateral = distance > 38 && distance <= 64 && halfWidth > minHitHalfWidth
  const inset = lateral ? Math.min(halfWidth * 0.8, distance - 38) / distance : 0
  const offset = { x: -dx * inset, y: -dy * inset }
  const shift = correct?.(offset)
  return { x: to.x + offset.x + (shift?.x ?? 0), y: to.y + offset.y + (shift?.y ?? 0) }
}

/** 接觸當幀補一道短弧。 */
export function meleeFx(fx: BattleFx, from: Point, to: Point, style: Slash) {
  const knell = style === 'knell'
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const center = { x: to.x - 9 * Math.cos(angle), y: to.y - 9 * Math.sin(angle) }
  const direction = to.x >= from.x ? 1 : -1
  fx.play('illustrations/effects/slash-' + style, center, knell ? 42 : 34, 115, {
    player: true, angle: angle - direction * 0.64, turn: direction * 1.08, alpha: 0.54,
  })
}
