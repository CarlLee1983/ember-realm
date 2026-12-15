import { growthRules, useEssence, type CharacterState } from './character'
import { checkSkillUse } from './skills'
import { checkUse, consumeItem, restore } from './consumables'
import { hitMonster, playerOffense } from './fight'
import { itemRef } from './items'
import { checkLearn } from './learning'
import { withinReach } from './movement'
import { classOf, emit, playerStats, type Session } from './session'
import { returnToTown } from './travel'
import type { CommandResult } from './commands/types'

/** 用掉一個消耗品並套用效果；用藥不算戰鬥。 */
export function useItem(s: Session, state: CharacterState, itemId: string): CommandResult {
  const used = consumeItem(s.inventory, s.items, itemId)
  if (!used.ok) return used
  const { item, use } = used
  const refused = checkUse(item, use, state) ?? (use.kind === 'learn-skill' ? checkLearn(classOf(s, state), state.level, s.learned, use.skillId) : null)
  if (refused) return { ok: false, reason: refused }
  s.inventory = used.inventory
  const restored = use.kind === 'restore' ? restore(state, use, playerStats(s, state)) : { state, hp: 0, mp: 0 }
  s.character = restored.state
  emit(s, { type: 'item-used', ...itemRef(item), hp: restored.hp, mp: restored.mp })
  if (use.kind === 'return-to-town') returnToTown(s)
  if (use.kind === 'grant-points') {
    s.character = useEssence(restored.state)
    emit(s, { type: 'points-gained', source: 'essence', points: growthRules.pointsPerEssence })
    emit(s, { type: 'save-due' })
  }
  if (use.kind === 'learn-skill') {
    s.learned = [...s.learned, use.skillId]
    emit(s, { type: 'skill-learned', skillId: use.skillId, name: s.skills[use.skillId]?.name ?? use.skillId })
    emit(s, { type: 'save-due' })
  }
  return { ok: true }
}

/** 施放技能：先檢查冷卻、MP、（重擊）目標，通過才扣 MP、開始冷卻並生效。 */
export function useSkill(s: Session, state: CharacterState, skillId: string): CommandResult {
  const skill = s.skills[skillId]
  if (!skill) return { ok: false, reason: 'unknown-skill' }
  const refused = checkSkillUse(skill, state.mp, s.cooldowns[skillId] ?? 0, s.timeMs)
  if (refused) return { ok: false, reason: refused }
  const { effect } = skill
  const monster = effect.kind === 'strike' ? s.monsters.find(other => other.id === s.target) : undefined
  if (effect.kind === 'strike' && !(monster && withinReach(s.map, s.player.position, monster.position))) return { ok: false, reason: 'no-target-in-range' }
  const paid = { ...state, mp: state.mp - skill.mpCost }
  s.cooldowns = { ...s.cooldowns, [skillId]: s.timeMs + skill.cooldownMs }
  emit(s, { type: 'skill-used', skillId, name: skill.name })
  if (effect.kind === 'strike' && monster) {
    const attacker = playerOffense(s, paid)
    s.character = hitMonster(s, paid, monster, { ...attacker, hit: attacker.hit + effect.hitBonus }, effect.damageMultiplier)
  } else if (effect.kind === 'buff') {
    s.buffs = [...s.buffs.filter(buff => buff.skillId !== skillId), { skillId, name: skill.name, effect, endsAt: s.timeMs + effect.durationMs }]
    s.character = paid
    emit(s, { type: 'buff-started', skillId, name: skill.name, durationMs: effect.durationMs })
  }
  return { ok: true }
}

export function expireBuffs(s: Session) {
  const ended = s.buffs.filter(buff => s.timeMs >= buff.endsAt)
  if (ended.length === 0) return
  s.buffs = s.buffs.filter(buff => s.timeMs < buff.endsAt)
  for (const { skillId, name } of ended) emit(s, { type: 'buff-ended', skillId, name })
}
