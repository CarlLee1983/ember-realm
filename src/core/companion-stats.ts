import { defenseRules } from '../data/combat'
import type { DerivedStatKey } from '../data/character'
import type { BuffEffect } from '../data/skills'
import type { CompanionState, CompanionStats } from './companions'
import { playerStats, type Session } from './session'

/** 玩家目前的同伴強化（衍生數值 companionPowerPct，百分點）；建角前是 0。召喚物與傭兵一視同仁。 */
function companionPower(s: Session): number {
  return s.character ? playerStats(s, s.character).companionPowerPct : 0
}

/** 同伴身上增益某個衍生數值鍵的加總。 */
const buffBonus = (companion: CompanionState, key: DerivedStatKey): number => companion.buffs.reduce((total, { effect }) => total + (effect.bonuses?.[key] ?? 0), 0)

const percentOf = (effect: BuffEffect) => effect.meleeDamagePercent ?? 0

/**
 * 同伴這個步長的實際數值：生成時算好的數值乘上同伴強化（最大 HP 與傷害）、加上增益（攻擊百分比與同伴強化先加，防禦、命中、迴避是固定值；
 * 遠程同伴吃遠程命中）。不寫進同伴實例，每次結算才算；強化提高時目前 HP 不補，降低時由呼叫端把 HP 夾回新上限。
 */
export function effectiveStats(s: Session, companion: CompanionState): CompanionStats {
  const power = companionPower(s)
  const { stats, kindData } = companion
  const attackPercent = companion.buffs.reduce((total, { effect }) => total + percentOf(effect), 0)
  return {
    maxHp: Math.round((stats.maxHp * (100 + power)) / 100),
    attack: Math.round((stats.attack * (100 + power + attackPercent)) / 100),
    defense: stats.defense + buffBonus(companion, 'defense'),
    hit: stats.hit + buffBonus(companion, (kindData.range ?? 1) > 1 ? 'rangedHit' : 'meleeHit'),
    dodge: stats.dodge + buffBonus(companion, 'dodge'),
  }
}

/** 同伴身上增益給的百分比減傷（百分點，夾在上限內）。 */
export function damageReductionOf(companion: CompanionState): number {
  return Math.min(defenseRules.damageReductionCap, buffBonus(companion, 'damageReduction'))
}
