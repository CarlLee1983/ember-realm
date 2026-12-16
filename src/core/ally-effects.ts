import type { BuffEffect, HealEffect, ShieldEffect, SkillDef } from '../data/skills'
import type { CharacterState } from './character'
import { effectiveStats } from './companion-stats'
import { replaceCompanion, type CompanionState } from './companions'
import { emit, type Session } from './session'
import { healAmount, castHeal } from './skill-effects'
import { inflict } from './status'
import { startBuff } from './status-effects'
import { castShield } from './status-skills'
import type { AllyId } from './allies'

const companionOf = (s: Session, id: number): CompanionState | undefined => s.companions.find(companion => companion.id === id)

/** 同伴得到一個增益（同一個技能重施只留新的、時間刷新）；時間不隨倍率縮放、不存檔。 */
export function buffCompanion(s: Session, id: number, skillId: string, name: string, effect: BuffEffect) {
  const companion = companionOf(s, id)
  if (companion) replaceCompanion(s, { ...companion, buffs: [...companion.buffs.filter(buff => buff.skillId !== skillId), { skillId, name, effect, endsAt: s.timeMs + effect.durationMs }] })
}

function healCompanion(s: Session, id: number, amount: number) {
  const companion = companionOf(s, id)
  if (companion) replaceCompanion(s, { ...companion, hp: Math.min(effectiveStats(s, companion).maxHp, companion.hp + amount) })
}

/** 同伴的護盾：吸收量 = 固定值加那隻同伴最大 HP 的比例；沿用護盾規則（重施取較大者、不疊加）。 */
function shieldCompanion(s: Session, id: number, effect: ShieldEffect) {
  const companion = companionOf(s, id)
  if (!companion) return
  const absorb = effect.amount + Math.floor((effectiveStats(s, companion).maxHp * (effect.maxHpPercent ?? 0)) / 100)
  const status = inflict(companion.status, 'shield', absorb, effect.durationMs, s.timeMs)
  if (!status) return
  replaceCompanion(s, { ...companion, status })
  emit(s, { type: 'status-applied', target: { kind: 'companion', id }, status: 'shield', durationMs: effect.durationMs })
}

/** 友方技能依序作用在每個受益者上：治療每個對象各自算同一個治療量（不吃魔法抗性）、增益與護盾走各自的規則；玩家用既有的施放函式。 */
export function castOnAllies(s: Session, state: CharacterState, skillId: string, skill: SkillDef, effect: HealEffect | BuffEffect | ShieldEffect, allies: readonly AllyId[]): CharacterState {
  let current = state
  for (const ally of allies) {
    if (effect.kind === 'heal') {
      if (ally === 'player') current = castHeal(s, current, effect)
      else healCompanion(s, ally, healAmount(s, current, effect))
    } else if (effect.kind === 'buff') {
      if (ally === 'player') startBuff(s, skillId, skill.name, effect)
      else buffCompanion(s, ally, skillId, skill.name, effect)
    } else if (ally === 'player') {
      current = castShield(s, current, effect)
    } else {
      shieldCompanion(s, ally, effect)
    }
  }
  return current
}
