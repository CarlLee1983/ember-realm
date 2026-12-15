import { growthRules, useEssence, type CharacterState } from './character'
import { checkSkillUse, type CastRejection } from './skills'
import { checkUse, consumeItem, restore } from './consumables'
import { checkFire, resolveFire, skillPlan } from './firing'
import { itemRef } from './items'
import { checkLearn } from './learning'
import { classOf, emit, playerStats, type Session } from './session'
import { castShield, castStatus } from './status-skills'
import { isControlled, hasStatus } from './status'
import type { SkillDef } from './skills'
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

/** 被控制什麼技能都不能用；被沉默只擋法術（技藝照常）。 */
function checkCasting(s: Session, skill: SkillDef): CastRejection | null {
  if (isControlled(s.playerStatus)) return 'controlled'
  return skill.spell && hasStatus(s.playerStatus, 'silence') ? 'silenced' : null
}

/**
 * 施放技能：先檢查控制與沉默、冷卻、MP、（重擊與對敵人的狀態技能）出手檢查（武器、彈藥、射程、視線），
 * 通過才扣 MP、開始冷卻並生效。
 */
export function useSkill(s: Session, state: CharacterState, skillId: string): CommandResult {
  const skill = s.skills[skillId]
  if (!skill) return { ok: false, reason: 'unknown-skill' }
  const blocked = checkCasting(s, skill) ?? checkSkillUse(skill, state.mp, s.cooldowns[skillId] ?? 0, s.timeMs)
  if (blocked) return { ok: false, reason: blocked }
  const { effect } = skill
  const aimed = effect.kind === 'strike' || (effect.kind === 'status' && effect.target === 'enemy')
  const monster = aimed ? s.monsters.find(other => other.id === s.target) : undefined
  const plan = aimed ? skillPlan(s, skill) : null
  const unfit = plan && checkFire(s, plan, monster)
  if (unfit) return { ok: false, reason: unfit }
  const paid = { ...state, mp: state.mp - skill.mpCost }
  s.cooldowns = { ...s.cooldowns, [skillId]: s.timeMs + skill.cooldownMs }
  emit(s, { type: 'skill-used', skillId, name: skill.name })
  if (effect.kind === 'strike' && plan) {
    s.character = resolveFire(s, paid, plan, monster, effect)
  } else if (effect.kind === 'status') {
    s.character = castStatus(s, paid, effect, plan, monster)
  } else if (effect.kind === 'shield') {
    s.character = castShield(s, paid, effect)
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
