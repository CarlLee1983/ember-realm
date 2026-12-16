import type { PassiveCondition, PassiveEffect, Skills } from '../data/skills'
import type { OnHitStatus } from '../data/status'
import { derivedStatKeys, type DerivedStats, type DerivedStatKey } from './stats'

/** 判斷被動條件需要的現況：目前 HP、HP 上限、手上武器的類型（徒手為 null）。 */
export interface PassiveContext {
  readonly hp: number
  readonly hpMax: number
  readonly weaponType: string | null
}

/** 條件成立的被動合起來，對玩家物理出手與受擊的影響。 */
export interface ActivePassives {
  /** 反應效果（反擊姿態）的觸發機率加成，0 到 1 的機率值。 */
  readonly reactionChanceBonus: number
  /** 物理出手的傷害提高的百分比。 */
  readonly damagePercent: number
  readonly onHit: readonly OnHitStatus[]
  readonly doubleDamageChances: readonly number[]
  /** 連擊窗口多幾毫秒（連舞）。 */
  readonly comboWindowMs: number
  /** 連擊層數上限多幾層（連舞）。 */
  readonly comboMaxStacks: number
}

/** 已學會的被動技能效果，依學會的順序。 */
export function learnedPassives(skills: Skills, learned: readonly string[]): readonly PassiveEffect[] {
  return learned.flatMap(id => {
    const effect = skills[id]?.effect
    return effect?.kind === 'passive' ? [effect] : []
  })
}

function conditionHolds(when: PassiveCondition | undefined, { hp, hpMax, weaponType }: PassiveContext): boolean {
  if (!when) return true
  if (when.hpBelow !== undefined && hp / hpMax >= when.hpBelow) return false
  return when.weaponTypes === undefined || (weaponType !== null && when.weaponTypes.includes(weaponType))
}

/** 條件成立的被動提供的衍生數值加成，加在 bonuses 上。 */
export function passiveBonuses(bonuses: Partial<DerivedStats>, passives: readonly PassiveEffect[], context: PassiveContext): Partial<DerivedStats> {
  const totals: Partial<Record<DerivedStatKey, number>> = { ...bonuses }
  for (const passive of passives.filter(({ when }) => conditionHolds(when, context))) {
    for (const key of derivedStatKeys) {
      const value = passive.bonuses?.[key]
      if (value !== undefined) totals[key] = (totals[key] ?? 0) + value
    }
  }
  return totals
}

export function activePassives(passives: readonly PassiveEffect[], context: PassiveContext): ActivePassives {
  const holding = passives.filter(({ when }) => conditionHolds(when, context))
  return {
    reactionChanceBonus: holding.reduce((total, passive) => total + (passive.reactionChanceBonus ?? 0), 0),
    damagePercent: holding.reduce((total, passive) => total + (passive.damagePercent ?? 0), 0),
    onHit: holding.flatMap(passive => (passive.onHit ? [passive.onHit] : [])),
    doubleDamageChances: holding.flatMap(passive => (passive.doubleDamageChance === undefined ? [] : [passive.doubleDamageChance])),
    comboWindowMs: holding.reduce((total, passive) => total + (passive.comboWindowMs ?? 0), 0),
    comboMaxStacks: holding.reduce((total, passive) => total + (passive.comboMaxStacks ?? 0), 0),
  }
}
