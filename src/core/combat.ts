import { combatCoefficients } from '../data/combat'
import type { Random } from './random'

export interface CombatStats {
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
}

const c = combatCoefficients

function hitChance(hit: number, dodge: number): number {
  const chance = c.hitChanceBase + (hit - dodge) * c.hitChancePerPoint
  return Math.min(c.hitChanceMax, Math.max(c.hitChanceMin, chance))
}

/**
 * 一次出手的結果。固定先取命中、再取傷害浮動兩個亂數（未命中時傷害那個也照取），
 * 讓亂數序列只取決於出手次數，與命中與否無關。
 */
export function rollAttack(random: Random, attacker: CombatStats, defender: CombatStats): { hit: boolean; damage: number } {
  const hitRoll = random()
  const spreadRoll = random()
  if (hitRoll >= hitChance(attacker.hit, defender.dodge)) return { hit: false, damage: 0 }
  const spread = Math.floor(spreadRoll * (2 * c.damageSpread + 1)) - c.damageSpread
  return { hit: true, damage: Math.max(c.minDamage, attacker.attack - defender.defense + spread) }
}
