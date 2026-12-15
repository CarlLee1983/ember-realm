import { growthRules, useEssence, type CharacterState } from './character'
import { checkSkillUse, hpCostOf, type CastRejection } from './skills'
import { checkUse, consumeItem, restore } from './consumables'
import { checkFire, resolveFire, skillPlan } from './firing'
import { itemRef } from './items'
import { checkLearn } from './learning'
import { classOf, emit, playerStats, type Session } from './session'
import { castDash, checkDash } from './dash'
import { castHeal, castMagicDamage, castMpRestore, castStealth } from './skill-effects'
import { breakStealth, startBuff } from './status-effects'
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

/** 被控制什麼技能都不能用；被沉默只擋法術（技藝照常）；施法動作還沒結束也不能再放。 */
function checkCasting(s: Session, skill: SkillDef): CastRejection | null {
  if (isControlled(s.playerStatus)) return 'controlled'
  if (skill.spell && hasStatus(s.playerStatus, 'silence')) return 'silenced'
  return s.timeMs < s.castEndsAt ? 'casting' : null
}

/**
 * 施放技能：先檢查被動、控制與沉默、施法動作、冷卻、MP 與 HP，再依技能種類做出手檢查（武器、彈藥、射程、視線；位移只看目標），
 * 通過才扣 MP 與 HP（HP 直接扣，不走受擊結算）、開始冷卻與施法動作並生效。
 * 對怪物的攻擊（重擊、攻擊法術、對敵人的狀態）出手後解除隱身；條件加成（突襲）在解除之前讀。
 */
export function useSkill(s: Session, state: CharacterState, skillId: string): CommandResult {
  const skill = s.skills[skillId]
  if (!skill) return { ok: false, reason: 'unknown-skill' }
  const { effect } = skill
  if (effect.kind === 'passive') return { ok: false, reason: 'passive-skill' }
  const hpCost = hpCostOf(skill, playerStats(s, state).hpMax)
  const blocked = checkCasting(s, skill) ?? checkSkillUse(skill, { mp: state.mp, hp: state.hp, hpCost }, s.cooldowns[skillId] ?? 0, s.timeMs)
  if (blocked) return { ok: false, reason: blocked }
  const aimed = effect.kind === 'strike' || effect.kind === 'magic-damage' || (effect.kind === 'status' && effect.target === 'enemy')
  const monster = s.monsters.find(other => other.id === s.target)
  const plan = aimed ? skillPlan(s, skill) : null
  const unfit = plan ? checkFire(s, plan, monster) : effect.kind === 'dash' ? checkDash(s, skill, monster) : null
  if (unfit) return { ok: false, reason: unfit }
  const paid = { ...state, mp: state.mp - skill.mpCost, hp: state.hp - hpCost }
  s.cooldowns = { ...s.cooldowns, [skillId]: s.timeMs + skill.cooldownMs }
  if (skill.castMs !== undefined) {
    s.castEndsAt = s.timeMs + skill.castMs
    s.nextAttackAt = Math.max(s.nextAttackAt, s.castEndsAt)
  }
  emit(s, { type: 'skill-used', skillId, name: skill.name })
  const bonus = skill.statusBonus && hasStatus(s.playerStatus, skill.statusBonus.status) ? skill.statusBonus.multiplier : 1
  const flatDamage = Math.round(hpCost * (skill.hpDamageRatio ?? 0))
  s.character = paid
  if (effect.kind === 'strike' && plan) {
    s.character = resolveFire(s, paid, plan, monster, { hitBonus: effect.hitBonus, damageMultiplier: effect.damageMultiplier * bonus, flatDamage, onHit: effect.onHit })
  } else if (effect.kind === 'magic-damage' && plan) {
    s.character = castMagicDamage(s, paid, plan, monster, effect.power, bonus, flatDamage)
  } else if (effect.kind === 'status') {
    s.character = castStatus(s, paid, effect, plan, monster)
  } else if (effect.kind === 'shield') {
    s.character = castShield(s, paid, effect)
  } else if (effect.kind === 'buff') {
    startBuff(s, skillId, skill.name, effect)
  } else if (effect.kind === 'heal') {
    s.character = castHeal(s, paid, effect)
  } else if (effect.kind === 'mp-restore') {
    s.character = castMpRestore(s, paid, effect)
  } else if (effect.kind === 'stealth') {
    s.character = castStealth(s, paid, effect, skillId)
  } else if (effect.kind === 'dash' && monster) {
    castDash(s, effect, monster)
  }
  if (aimed) breakStealth(s)
  return { ok: true }
}

export function expireBuffs(s: Session) {
  const ended = s.buffs.filter(buff => s.timeMs >= buff.endsAt)
  if (ended.length === 0) return
  s.buffs = s.buffs.filter(buff => s.timeMs < buff.endsAt)
  for (const { skillId, name } of ended) emit(s, { type: 'buff-ended', skillId, name })
}
