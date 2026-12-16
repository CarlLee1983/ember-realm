import type { CharacterState } from './character'
import { effectiveStats } from './companion-stats'
import { replaceCompanion } from './companions'
import { playerStats, type Session } from './session'
import type { ActiveBuff } from './skills'
import { STEP_MS } from './timing'

/** 這一步剛好跨過一個整秒：增益的持續回復（BuffEffect.regenPercent）每秒結算一次。 */
const crossedSecond = (s: Session) => Math.floor(s.timeMs / 1000) > Math.floor((s.timeMs - STEP_MS) / 1000)

/** 身上增益給的每秒回復百分比加總。 */
const regenPercentOf = (buffs: readonly ActiveBuff[]) => buffs.reduce((total, { effect }) => total + (effect.regenPercent ?? 0), 0)

const regenAmount = (maxHp: number, percent: number) => Math.max(1, Math.floor((maxHp * percent) / 100))

/**
 * 增益的持續回復：每過一整秒，玩家與每隻同伴各依自己身上增益的百分比回復最大 HP（戰鬥中也回，補到上限為止）；
 * 不發事件，HP 變化看快照。回傳玩家更新後的狀態。
 */
export function regenFromBuffs(s: Session, state: CharacterState): CharacterState {
  if (!crossedSecond(s)) return state
  for (const { id } of s.companions) {
    const companion = s.companions.find(other => other.id === id)
    const percent = companion ? regenPercentOf(companion.buffs) : 0
    if (!companion || percent <= 0) continue
    const { maxHp } = effectiveStats(s, companion)
    replaceCompanion(s, { ...companion, hp: Math.min(maxHp, companion.hp + regenAmount(maxHp, percent)) })
  }
  const percent = regenPercentOf(s.buffs)
  if (percent <= 0) return state
  const { hpMax } = playerStats(s, state)
  return { ...state, hp: Math.min(hpMax, state.hp + regenAmount(hpMax, percent)) }
}
