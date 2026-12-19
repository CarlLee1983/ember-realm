import { satietyRules } from '../data/satiety'
import { growthRules, useEssence, type CharacterState } from './character'
import { checkSkillUse, hpCostOf, isAimedSkill, targetsEnemySpell, type CastRejection, type SkillRejection } from './skills'
import { checkUse, consumeItem, restore } from './consumables'
import { activeForm, playerWeapon, skillBlockedByForm } from './form-gear'
import { checkTransform, startForm } from './forms'
import { attackReachTile, checkFire, lacksRequiredWeapon, resolveFire, skillPlan, type FirePlan } from './firing'
import { itemRef } from './items'
import { checkLearn } from './learning'
import { classOf, clearPendingSkill, emit, playerStats, type Session } from './session'
import { blocksActing } from './encumbrance'
import { castDash, checkDash } from './dash'
import { checkCombo, gainCombo } from './combo'
import { canApproach } from './movement'
import { tileOf } from './map'
import { castHeal, castMagicDamage, castMpRestore, castStealth } from './skill-effects'
import { castSummon, checkSummon } from './summon'
import { resolveAllies, type AllyChoice } from './allies'
import { castOnAllies } from './ally-effects'
import { castRally, checkCompanionSkill } from './companion-skills'
import { carryCompanions } from './companions'
import { breakStealth, startBuff } from './status-effects'
import { castShield, castStatus } from './status-skills'
import { bonusMultiplier, isControlled, hasStatus } from './status'
import type { SkillDef } from './skills'
import { returnToSettlement } from './travel'
import type { CommandResult } from './commands/types'
import type { MonsterState } from './monsters'

/** 用掉一個消耗品並套用效果；用藥不算戰鬥。formId 只有變身卷軸用：要進入的形態（沒帶回 needs-target、選不到回 form-unavailable，卷軸都不消耗）。 */
export function useItem(s: Session, state: CharacterState, itemId: string, formId?: string): CommandResult {
  const used = consumeItem(s.inventory, s.items, itemId)
  if (!used.ok) return used
  const { item, use } = used
  const refused = checkUse(item, use, state) ?? (use.kind === 'learn-skill' ? checkLearn(classOf(s, state), state.level, s.learned, use.skillId) : null) ?? (use.kind === 'transform' ? checkTransform(s, state, use, formId) : null)
  if (refused) return { ok: false, reason: refused }
  if (use.kind === 'open-teleport') {
    emit(s, { type: 'teleport-list-opened' })
    return { ok: true }
  }
  s.inventory = used.inventory
  const restored = use.kind === 'restore' ? restore(state, use, playerStats(s, state)) : { state, hp: 0, mp: 0 }
  const fed = use.kind === 'eat' ? Math.min(satietyRules.max, restored.state.satiety + use.satiety) : restored.state.satiety
  s.character = { ...restored.state, satiety: fed }
  emit(s, { type: 'item-used', ...itemRef(item), hp: restored.hp, mp: restored.mp, satiety: fed - restored.state.satiety })
  if (use.kind === 'buff') startBuff(s, `item:${itemId}`, item.name, use)
  if (use.kind === 'return-to-settlement') returnToSettlement(s)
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
  if (use.kind === 'transform' && formId !== undefined) s.character = startForm(s, s.character, formId, use.durationMs)
  return { ok: true }
}

/** 被控制什麼技能都不能用；被沉默只擋法術（技藝照常）；形態封鎖的職業技能放不出來；施法動作還沒結束也不能再放。 */
function checkCasting(s: Session, skillId: string, skill: SkillDef): CastRejection | null {
  if (blocksActing(s.load)) return 'overloaded'
  if (isControlled(s.playerStatus)) return 'controlled'
  if (skill.spell && hasStatus(s.playerStatus, 'silence')) return 'silenced'
  const form = activeForm(s)
  if (form && skillBlockedByForm(form.def.skillRule, skillId, skill)) return 'form-blocked'
  return s.timeMs < s.castEndsAt ? 'casting' : null
}

/** 施放技能；沒有這個技能回 unknown-skill，其餘見 castSkill。ally 指定友方，monsterId 只指定這次敵方法術的目標。 */
export function useSkill(s: Session, state: CharacterState, skillId: string, ally?: AllyChoice, monsterId?: number): CommandResult {
  const skill = s.skills[skillId]
  return skill ? castSkill(s, state, skillId, skill, ally, targetsEnemySpell(skill) ? monsterId : undefined) : { ok: false, reason: 'unknown-skill' }
}

export type CastResult = { readonly ok: true } | { readonly ok: false; readonly reason: SkillRejection }

/**
 * 施放技能：先檢查被動、控制與沉默、施法動作、冷卻、MP 與 HP，再做出手檢查（武器類型、彈藥、射程、視線；位移只看目標），
 * 通過才扣 MP 與 HP（HP 直接扣，不走受擊結算）、開始冷卻與施法動作並生效。
 * 已選了目標但在射程外：走得到射程內有視線的格子就先不扣任何東西、記下技能，由追擊（pursue）走過去再施放；走不到才拒絕 out-of-range。
 * 對怪物的攻擊（重擊、攻擊法術、對敵人的狀態）出手後解除隱身；條件加成（突襲）在解除之前讀。
 * 形態封鎖的職業技能在扣資源之前就拒絕（form-blocked）；進入形態的技能不受封鎖，已有形態時直接取代。
 * 友方技能（beneficiary）先解出受益者，指定的同伴不存在就拒絕；號令與喚歸先看有沒有同伴（見 checkCompanionSkill）；這些拒絕都發生在扣 MP 之前。
 */
export function castSkill(s: Session, state: CharacterState, skillId: string, skill: SkillDef, ally?: AllyChoice, monsterId?: number): CastResult {
  const { effect } = skill
  if (effect.kind === 'passive') return { ok: false, reason: 'passive-skill' }
  const hpCost = hpCostOf(skill, playerStats(s, state).hpMax)
  const blocked = checkCasting(s, skillId, skill) ?? checkCombo(s, skill) ?? checkSkillUse(skill, { mp: state.mp, hp: state.hp, hpCost }, s.cooldowns[skillId] ?? 0, s.timeMs)
  if (blocked) return { ok: false, reason: blocked }
  const crowded = effect.kind === 'summon' ? checkSummon(s, skillId, effect) : null
  if (crowded) return { ok: false, reason: crowded }
  const aimed = isAimedSkill(skill)
  const monster = s.monsters.find(other => other.id === (monsterId ?? s.target))
  if (monsterId !== undefined && !monster) return { ok: false, reason: 'monster-not-found' }
  const lacking = checkCompanionSkill(s, skill, monster)
  if (lacking) return { ok: false, reason: lacking }
  const allied = skill.beneficiary === 'ally' && (effect.kind === 'heal' || effect.kind === 'buff' || effect.kind === 'shield') ? resolveAllies(s, skill, ally) : null
  if (allied && !allied.ok) return { ok: false, reason: allied.reason }
  const plan = aimed ? skillPlan(s, skill) : null
  const unfit = plan ? checkFire(s, plan, monster) : checkUnaimed(s, skill, monster)
  if (unfit === 'no-target-in-range' && plan && monster) return startApproach(s, skillId, plan, monster, monsterId)
  if (unfit) return { ok: false, reason: unfit }
  if ((aimed || effect.kind === 'dash') && s.hitReactions && s.timeMs <= s.hitReactions.player.until) {
    clearPendingSkill(s)
    s.pendingSkill = { skillId, waitFor: 'recovery', monsterId }
    return { ok: true }
  }
  if (monsterId !== undefined || s.pendingSkill?.skillId === skillId) clearPendingSkill(s)
  const paid = { ...state, mp: state.mp - skill.mpCost, hp: state.hp - hpCost }
  s.cooldowns = { ...s.cooldowns, [skillId]: s.timeMs + skill.cooldownMs }
  if (skill.castMs !== undefined) {
    s.castEndsAt = s.timeMs + skill.castMs
    s.nextAttackAt = Math.max(s.nextAttackAt, s.castEndsAt)
  }
  emit(s, { type: 'skill-used', skillId, name: skill.name, ...(monsterId === undefined ? {} : { monsterId }) })
  const bonus = bonusMultiplier(s.playerStatus, skill.statusBonus)
  const flatDamage = Math.round(hpCost * (skill.hpDamageRatio ?? 0))
  s.character = paid
  if (allied?.ok && (effect.kind === 'heal' || effect.kind === 'buff' || effect.kind === 'shield')) {
    s.character = castOnAllies(s, paid, skillId, skill, effect, allied.allies)
  } else if (effect.kind === 'strike' && plan) {
    const detonate = effect.detonate && { status: effect.detonate.status, perStackMultiplier: effect.detonate.perStackMultiplier * bonus }
    s.character = resolveFire(s, paid, plan, monster, { skillId, hitBonus: effect.hitBonus, damageMultiplier: effect.damageMultiplier * bonus, flatDamage, onHit: effect.onHit, marks: effect.marks, detonate })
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
  } else if (effect.kind === 'summon') {
    castSummon(s, paid, skillId, effect)
  } else if (effect.kind === 'rally' && monster) {
    castRally(s, skillId, skill, effect, monster)
  } else if (effect.kind === 'recall') {
    carryCompanions(s)
  } else if (effect.kind === 'enter-form') {
    s.character = startForm(s, paid, effect.formId, effect.durationMs)
  }
  gainCombo(s, s.character ?? paid, skill)
  if (aimed) breakStealth(s)
  return { ok: true }
}

/** 不需要瞄準的技能的出手檢查：要求的武器類型（增益也可以要求），位移另外看目標。 */
function checkUnaimed(s: Session, skill: SkillDef, target: MonsterState | undefined): 'weapon-mismatch' | 'no-target-in-range' | 'dash-blocked' | null {
  if (lacksRequiredWeapon(skill.requiresWeapon, playerWeapon(s).typeId)) return 'weapon-mismatch'
  return skill.effect.kind === 'dash' ? checkDash(s, skill, skill.effect, target) : null
}

/**
 * 目標在技能射程外：路徑上有能出手的格子就記下技能，之後由 pursue 走過去再施放（後下的技能取代先前等著的）。
 * 通常在接受指令時撤掉不同射程的舊路徑。有硬直佇列時則由 pursue 在實際移動前重驗。
 */
function startApproach(s: Session, skillId: string, plan: FirePlan, target: MonsterState, monsterId?: number): CastResult {
  if (!canApproach(s.pathfinder, s.player.position, tileOf(target.position), attackReachTile(s, target.position, plan.range))) return { ok: false, reason: 'out-of-range' }
  if (monsterId !== s.pendingSkill?.monsterId) {
    s.player = { ...s.player, route: [], chaseGoal: null }
  } else if (!s.hitReactions) {
    const waiting = s.pendingSkill && s.skills[s.pendingSkill.skillId]
    const approachRange = waiting ? skillPlan(s, waiting).range : playerWeapon(s).range
    if (plan.range !== approachRange) s.player = { ...s.player, route: [], chaseGoal: null }
  }
  s.pendingSkill = { skillId, waitFor: 'range', monsterId }
  return { ok: true }
}

export function expireBuffs(s: Session) {
  const ended = s.buffs.filter(buff => s.timeMs >= buff.endsAt)
  if (ended.length === 0) return
  s.buffs = s.buffs.filter(buff => s.timeMs < buff.endsAt)
  for (const { skillId, name } of ended) emit(s, { type: 'buff-ended', skillId, name })
}
