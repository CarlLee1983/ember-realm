import type { HealEffect, MpRestoreEffect, StealthEffect } from '../data/skills'
import { deriveStats, type CharacterState } from './character'
import { rollMagicDamage } from './combat'
import { damageMonster } from './fight'
import { spendAmmo, targetsOf, type FirePlan } from './firing'
import type { MonsterState } from './monsters'
import { attributesOf, classOf, emit, enterCombat, playerStats, replaceMonster, type Session } from './session'
import { inflictOnPlayer } from './status-effects'

/**
 * 玩家的攻擊法術：受影響的怪物依範圍規則的順序，各取一個變異亂數，傷害 =（威力 + 魔法傷害）乘變異，再套該怪物的魔法抗性、
 * 乘條件加成倍率、加上耗血傷害；必中、不吃防禦。全部結算完才扣彈藥（法術預設不吃彈藥）。
 */
export function castMagicDamage(s: Session, state: CharacterState, plan: FirePlan, target: MonsterState | undefined, power: number, multiplier: number, flatDamage: number): CharacterState {
  enterCombat(s)
  const { magicDamage } = playerStats(s, state)
  let current = state
  for (const { id } of targetsOf(s, plan, target)) {
    const monster = s.monsters.find(other => other.id === id)
    if (!monster) continue
    const damage = Math.round(rollMagicDamage(s.random, power, magicDamage, monster.kindData.magicResist) * multiplier) + flatDamage
    emit(s, { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id }, hit: true, damage, magic: true })
    const result = damageMonster(s, current, monster, damage)
    current = result.state
    if (result.monster) replaceMonster(s, result.monster)
  }
  spendAmmo(s, plan)
  return current
}

/** 治療量：基礎量 + 智力階梯的魔法傷害加成（不含裝備）+ 裝備與增益的治癒加成（healBonus，燈杖給），不吃魔法抗性；治療自己與友方範圍的每個對象共用。 */
export function healAmount(s: Session, state: CharacterState, effect: HealEffect): number {
  return effect.amount + deriveStats(attributesOf(s, state), state.level, classOf(s, state)).magicDamage + playerStats(s, state).healBonus
}

/** 治療自己：回復量見 healAmount，補到上限為止。 */
export function castHeal(s: Session, state: CharacterState, effect: HealEffect): CharacterState {
  const { hpMax } = playerStats(s, state)
  const hp = Math.min(hpMax, state.hp + healAmount(s, state, effect))
  emit(s, { type: 'recovered', hp: hp - state.hp, mp: 0 })
  return { ...state, hp }
}

/** 回復 MP 的固定量，補到上限為止。 */
export function castMpRestore(s: Session, state: CharacterState, effect: MpRestoreEffect): CharacterState {
  const mp = Math.min(playerStats(s, state).mpMax, state.mp + effect.amount)
  emit(s, { type: 'recovered', hp: 0, mp: mp - state.mp })
  return { ...state, mp }
}

/** 進入隱身：記下是哪個技能施放的，之後被解除時才知道要觸發哪個 onBreak。 */
export function castStealth(s: Session, state: CharacterState, effect: StealthEffect, skillId: string): CharacterState {
  inflictOnPlayer(s, 'stealth', 0, effect.durationMs)
  s.stealthSource = skillId
  return state
}
