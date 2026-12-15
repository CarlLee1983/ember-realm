import { combatCoefficients, magicRules } from '../data/combat'
import type { Random } from './random'
import { magicResistReduction } from './status'
import type { DerivedStats } from './stats'

export interface CombatStats {
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
}

/** 近戰出手與受擊用的戰鬥數值：玩家受擊也用它（迴避與防禦），反擊用它的攻擊。 */
export function meleeStats(stats: DerivedStats): CombatStats {
  return { attack: stats.meleeDamage, defense: stats.defense, hit: stats.meleeHit, dodge: stats.dodge }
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
  return { hit: true, damage: damageOf(spreadRoll, attacker, defender) }
}

/** 必中的傷害（反擊用）：只取一個傷害浮動亂數。 */
export function rollDamage(random: Random, attacker: CombatStats, defender: CombatStats): number {
  return damageOf(random(), attacker, defender)
}

/**
 * 魔法傷害（見 GLOSSARY「魔法傷害」）：（威力 + 魔法傷害數值）乘 1 ± 變異，再套目標魔法抗性的減免，最少 1。
 * 必中、不吃防禦；只取一個亂數（變異）。玩家與怪物的法術共用。
 */
export function rollMagicDamage(random: Random, power: number, magicDamage: number, magicResist: number): number {
  const variation = 1 + (random() * 2 - 1) * magicRules.variation
  const reduced = ((power + magicDamage) * variation * (100 - magicResistReduction(magicResist))) / 100
  return Math.max(c.minDamage, Math.round(reduced))
}

function damageOf(spreadRoll: number, attacker: CombatStats, defender: CombatStats): number {
  const spread = Math.floor(spreadRoll * (2 * c.damageSpread + 1)) - c.damageSpread
  return Math.max(c.minDamage, attacker.attack - defender.defense + spread)
}
