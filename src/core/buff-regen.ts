import type { CharacterState } from './character'
import { effectiveStats } from './companion-stats'
import { replaceCompanion } from './companions'
import { playerStats, type Session } from './session'
import type { ActiveBuff } from './skills'
import { STEP_MS } from './timing'

/** 以各增益的施放時刻為起點，續玩也能從剩餘時間還原週期。只加總這一步滿整秒的增益。 */
function duePercent(buffs: readonly ActiveBuff[], now: number): number {
  let percent = 0
  for (const { effect, endsAt } of buffs) {
    if (!effect.regenPercent) continue
    const start = endsAt - effect.durationMs
    const elapsed = Math.min(now, endsAt) - start
    if (Math.floor(elapsed / 1000) > Math.floor((now - STEP_MS - start) / 1000)) percent += effect.regenPercent
  }
  return percent
}

const regenAmount = (maxHp: number, percent: number) => Math.max(1, Math.floor((maxHp * percent) / 100))

/**
 * 增益的持續回復：每過一整秒，玩家與每隻同伴各依自己身上增益的百分比回復最大 HP（戰鬥中也回，補到上限為止）；
 * 不發事件，HP 變化看快照。回傳玩家更新後的狀態。
 */
export function regenFromBuffs(s: Session, state: CharacterState, buffs: Session['buffs'], companions: Session['companions']): CharacterState {
  for (const previous of companions) {
    const percent = duePercent(previous.buffs, s.timeMs)
    if (percent <= 0) continue
    const companion = s.companions.find(other => other.id === previous.id)
    if (!companion) continue
    const { maxHp } = effectiveStats(s, companion)
    replaceCompanion(s, { ...companion, hp: Math.min(maxHp, companion.hp + regenAmount(maxHp, percent)) })
  }
  const percent = duePercent(buffs, s.timeMs)
  if (percent <= 0) return state
  const { hpMax } = playerStats(s, state)
  return { ...state, hp: Math.min(hpMax, state.hp + regenAmount(hpMax, percent)) }
}
