import type { ShieldEffect, StatusEffect } from '../data/skills'
import type { CharacterState } from './character'
import { spendAmmo, targetsOf, type FirePlan } from './firing'
import { provoke, type MonsterState } from './monsters'
import { assignTarget, retargetable } from './monster-target'
import { enterCombat, playerStats, replaceMonster, type Session } from './session'
import { inflictOnMonster, inflictOnPlayer, statusLands } from './status-effects'
import { successChance } from './status'

/**
 * 嘲諷（見 GLOSSARY「嘲諷」）：返回中與已進安全區的怪物不受影響（不取亂數、不掛狀態）；其餘依一般的狀態成功率判斷，成功就掛上嘲諷、
 * 經「指定怪物目標」把目標設為玩家（閒置的被拉動開始追擊）；失敗只算出手，激怒閒置的怪物。
 */
function castTaunt(s: Session, monster: MonsterState, effect: StatusEffect): MonsterState {
  if (!retargetable(s, monster)) return monster
  if (!statusLands(s, monster, effect.status, effect.successPercent)) return provoke(monster, s.timeMs)
  return assignTarget(s, inflictOnMonster(s, monster, effect.status, 0, effect.durationMs), null)
}

/**
 * 施放對敵人或自己的狀態技能：各目標（依範圍規則的順序）各自判斷免疫與成功率（免疫不取亂數，其餘各取一個），
 * 成功就掛上狀態。對怪物施放算出手：怪物被激怒、進入戰鬥，彈藥照扣。
 */
export function castStatus(s: Session, state: CharacterState, effect: StatusEffect, plan: FirePlan | null, target: MonsterState | undefined): CharacterState {
  const strength = effect.strength ?? 0
  if (effect.target === 'self') {
    if (s.random() < successChance(effect.successPercent, playerStats(s, state).magicResist, 0)) inflictOnPlayer(s, effect.status, strength, effect.durationMs, effect.maxStacks)
    return state
  }
  if (!plan) return state
  enterCombat(s)
  for (const monster of targetsOf(s, plan, target)) {
    if (effect.status === 'taunt') {
      replaceMonster(s, castTaunt(s, monster, effect))
      continue
    }
    const lands = statusLands(s, monster, effect.status, effect.successPercent)
    replaceMonster(s, provoke(lands ? inflictOnMonster(s, monster, effect.status, strength, effect.durationMs, effect.maxStacks) : monster, s.timeMs))
  }
  spendAmmo(s, plan)
  return state
}

/** 施放護盾：吸收量 = 固定值 + 最大 HP 的比例（無條件捨去）；已有護盾時剩餘量與新的取較大者，時間刷新，不疊加。 */
export function castShield(s: Session, state: CharacterState, effect: ShieldEffect): CharacterState {
  const absorb = effect.amount + Math.floor((playerStats(s, state).hpMax * (effect.maxHpPercent ?? 0)) / 100)
  inflictOnPlayer(s, 'shield', absorb, effect.durationMs)
  return state
}
