import type { CompanionState } from './companions'
import { effectiveStats } from './companion-stats'
import { checkUse } from './consumables'
import { validHearthMark } from './hearth-ring'
import { itemInfo } from './items'
import { playerStats, type Session } from './session'
import { inflict } from './status'
import { recipeOf } from '../data/smith'
import { comboRules } from '../data/status'
import { activePassives, learnedPassives } from './passives'
import { playerWeapon } from './form-gear'
import type { ActiveBuff, ShieldEffect } from './skills'
import type { SaveData } from './save'

type ResumeEffects = NonNullable<SaveData['resumeEffects']>

/** 保存回程記點、追蹤配方、效果來源與剩餘毫秒。 */
export function captureResumeEffects(s: Session): ResumeEffects {
  const timers = (buffs: readonly ActiveBuff[]) => buffs.map(({ skillId, endsAt }) => ({ skillId, remainingMs: endsAt - s.timeMs }))
  // 和 savedCompanions 一樣依雇用順序排，排除召喚物；讀檔會重編同伴 id。
  const hires = s.companions.flatMap(c => {
    if (c.hireId === null || c.expiresAt === null) return []
    const shield = resumeShield(s, c)
    return [{ hireId: c.hireId, remainingMs: c.expiresAt - s.timeMs, buffs: timers(c.buffs), ...(shield && { shield }) }]
  })
  const stealth = s.playerStatus.entries.find(entry => entry.kind === 'stealth')
  const combo = s.playerStatus.entries.find(entry => entry.kind === 'combo')
  const shield = resumeShield(s)
  return {
    ...(s.hearthMark && { hearthMark: { ...s.hearthMark } }),
    ...(s.trackedRecipeId && { trackedRecipeId: s.trackedRecipeId }),
    ...(hires.some(c => c.shield || c.buffs.length) && { hires }),
    ...(stealth && s.stealthSource && { stealth: { skillId: s.stealthSource, remainingMs: stealth.endsAt - s.timeMs } }),
    ...(combo && { combo: { stacks: combo.stacks, remainingMs: combo.endsAt - s.timeMs } }),
    ...(shield && { shield }),
    ...(s.castEndsAt > s.timeMs && { castRemainingMs: s.castEndsAt - s.timeMs }),
    buffs: timers(s.buffs),
    cooldowns: s.learned.flatMap(skillId => {
      const remainingMs = (s.cooldowns[skillId] ?? 0) - s.timeMs
      return remainingMs > 0 ? [{ skillId, remainingMs }] : []
    }),
  }
}

function buffSource(s: Session, id: string, remainingMs: number) {
  if (id.startsWith('item:')) {
    const itemId = id.slice(5)
    if (!s.character || !Object.hasOwn(s.items, itemId)) return
    const item = itemInfo(s.items, itemId)
    const use = s.items[itemId]?.use
    if (item && use?.kind === 'buff' && !checkUse(item, use, s.character)) return { name: item.name, effect: use }
    return
  }
  if (!s.learned.includes(id)) return
  const skill = s.skills[id]
  const effect = skill?.effect
  if (effect?.kind === 'buff') {
    // 友方技能冷卻結束後可能已改對別人重施。
    const recast = skill.beneficiary === 'ally' && effect.durationMs - remainingMs >= skill.cooldownMs
    if (recast || timingMatches(s, id, effect.durationMs, remainingMs)) return { name: skill.name, effect }
  }
  if (effect?.kind === 'stealth' && effect.onBreak) {
    // 解除隱身的時刻必須落在該次技能的持續時間內。
    const sinceBreak = effect.onBreak.durationMs - remainingMs
    const cooldown = Math.max(0, (s.cooldowns[id] ?? 0) - s.timeMs)
    if (cooldown >= skill.cooldownMs - effect.durationMs - sinceBreak && cooldown <= Math.max(0, skill.cooldownMs - sinceBreak)) {
      return { name: skill.name, effect: effect.onBreak }
    }
  }
}

/** 僅在讀檔初始化呼叫，已學技能已由 restoreLearned 依職業過濾。 */
export function restoreResumeEffects(s: Session, value: ResumeEffects) {
  if (!s.character || s.character.hp <= 0) return
  const { castRemainingMs, shield, stealth, combo, trackedRecipeId } = value
  // 記點跟著角色保留，是否穿戴戒指由返回命令判斷。勿讓外部資料持有可改寫的參照。
  if (validHearthMark(s.world, value.hearthMark)) s.hearthMark = { ...value.hearthMark }
  if (trackedRecipeId && recipeOf(trackedRecipeId)) s.trackedRecipeId = trackedRecipeId
  const cooldowns: Record<string, number> = {}
  for (const { skillId, remainingMs } of value.cooldowns) {
    if (!s.learned.includes(skillId)) continue
    const skill = s.skills[skillId]
    if (!skill || skill.effect.kind === 'passive') continue
    cooldowns[skillId] = Math.max(cooldowns[skillId] ?? 0, s.timeMs + Math.min(remainingMs, skill.cooldownMs))
  }
  s.cooldowns = cooldowns
  const buffs: ActiveBuff[] = []
  for (const { skillId, remainingMs } of value.buffs) {
    if (stealth?.skillId === skillId) continue
    const source = buffSource(s, skillId, remainingMs)
    if (!source || remainingMs > source.effect.durationMs) continue
    const group = source.effect.group
    if (buffs.some(buff => buff.skillId === skillId || (group !== undefined && buff.effect.group === group))) continue
    buffs.push({ skillId, ...source, endsAt: s.timeMs + remainingMs })
  }
  s.buffs = buffs
  if (stealth && s.learned.includes(stealth.skillId)) {
    const effect = s.skills[stealth.skillId]?.effect
    if (effect?.kind === 'stealth' && timingMatches(s, stealth.skillId, effect.durationMs, stealth.remainingMs)) {
      s.playerStatus = inflict(s.playerStatus, 'stealth', 0, stealth.remainingMs, s.timeMs) ?? s.playerStatus
      s.stealthSource = stealth.skillId
    }
  }
  if (combo && s.learned.some(id => s.skills[id]?.comboGain)) {
    const passives = activePassives(learnedPassives(s.skills, s.learned), {
      hp: s.character.hp, hpMax: playerStats(s, s.character).hpMax, weaponType: playerWeapon(s).typeId,
    })
    const maxStacks = comboRules.maxStacks + passives.comboMaxStacks
    if (combo.stacks <= maxStacks && combo.remainingMs <= comboRules.windowMs + passives.comboWindowMs) {
      s.playerStatus = inflict(s.playerStatus, 'combo', 0, combo.remainingMs, s.timeMs, maxStacks, combo.stacks) ?? s.playerStatus
    }
  }
  // 可由冷卻推回時一律採用，不能拿零冷卻法術的短鎖提早解鎖。
  let lock = 0
  for (const [id, readyAt] of Object.entries(cooldowns)) {
    const skill = s.skills[id]
    if (skill?.castMs && readyAt > s.timeMs) lock = Math.max(lock, skill.castMs - skill.cooldownMs + readyAt - s.timeMs)
  }
  if (!lock && castRemainingMs && s.learned.some(id => timingMatches(s, id, s.skills[id]?.castMs ?? 0, castRemainingMs))) {
    lock = castRemainingMs
  }
  if (lock > 0) {
    s.castEndsAt = s.timeMs + lock
    s.nextAttackAt = Math.max(s.nextAttackAt, s.castEndsAt)
  }
  if (shield && s.learned.includes(shield.skillId)) {
    const effect = s.skills[shield.skillId]?.effect
    if (effect?.kind === 'shield' && timingMatches(s, shield.skillId, effect.durationMs, shield.remainingMs)) {
      if (shield.strength <= shieldLimit(s, effect)) s.playerStatus = inflict(s.playerStatus, 'shield', shield.strength, shield.remainingMs, s.timeMs) ?? s.playerStatus
    }
  }
}

function shieldLimit(s: Session, effect: ShieldEffect, companion?: CompanionState) {
  if (!s.character) return 0
  const maxHp = companion ? effectiveStats(s, companion).maxHp : playerStats(s, s.character).hpMax
  return effect.amount + Math.floor(maxHp * (effect.maxHpPercent ?? 0) / 100)
}

/** 現有職業各只有一招護盾。卸裝後最大 HP 可能下降，寫入前即套用讀取時的上限。 */
function resumeShield(s: Session, companion?: CompanionState) {
  const shield = (companion?.status ?? s.playerStatus).entries.find(entry => entry.kind === 'shield')
  if (!shield) return
  const remainingMs = shield.endsAt - s.timeMs
  for (const skillId of s.learned) {
    if (companion && s.skills[skillId]?.beneficiary !== 'ally') continue
    const effect = s.skills[skillId]?.effect
    if (effect?.kind === 'shield' && timingMatches(s, skillId, effect.durationMs, remainingMs)) {
      return Object.freeze({ skillId, remainingMs, strength: Math.min(shield.strength, shieldLimit(s, effect, companion)) })
    }
  }
}

/** 同一次施法的效果與冷卻必須經過相同時間，零冷卻法術仍有施法鎖。 */
function timingMatches(s: Session, id: string, duration: number, remaining: number): boolean {
  const skill = s.skills[id]
  return !!skill && remaining <= duration && Math.max(0, (s.cooldowns[id] ?? 0) - s.timeMs)
    === Math.max(0, skill.cooldownMs - duration + remaining)
}

/** 只接受 v8 已還原、順序與契約都相符的傭兵。 */
export function restoreHireEffects(s: Session, value: ResumeEffects) {
  if (!s.character || s.character.hp <= 0) return
  const { hires } = value
  if (!hires || hires.length !== s.companions.length) return
  if (!s.companions.every((c, i) => c.hireId && c.expiresAt !== null && hires[i]?.hireId === c.hireId
      && hires[i].remainingMs === c.expiresAt - s.timeMs)) return

  s.companions = s.companions.map((companion, index) => {
    const entry = hires[index]
    const buffs: ActiveBuff[] = []
    for (const { skillId, remainingMs } of entry.buffs) {
      if (!s.learned.includes(skillId)) continue
      const skill = s.skills[skillId]
      const effect = skill?.effect.kind === 'rally' ? skill.effect.buff
        : skill?.beneficiary === 'ally' && skill.effect.kind === 'buff' ? skill.effect : undefined
      if (!effect || remainingMs > effect.durationMs) continue
      // 冷卻結束後可能改對別人重施，原本較長的增益仍在。
      if (effect.durationMs - remainingMs < skill.cooldownMs && !timingMatches(s, skillId, effect.durationMs, remainingMs)) continue
      if (buffs.some(buff => buff.skillId === skillId || (effect.group !== undefined && buff.effect.group === effect.group))) continue
      buffs.push({ skillId, name: skill.name, effect, endsAt: s.timeMs + remainingMs })
    }
    let status = companion.status
    const shield = entry.shield
    if (shield && s.learned.includes(shield.skillId)) {
      const skill = s.skills[shield.skillId]
      if (skill?.beneficiary === 'ally' && skill.effect.kind === 'shield'
          && timingMatches(s, shield.skillId, skill.effect.durationMs, shield.remainingMs)
          && shield.strength <= shieldLimit(s, skill.effect, companion)) {
        status = inflict(status, 'shield', shield.strength, shield.remainingMs, s.timeMs) ?? status
      }
    }
    return { ...companion, buffs, status }
  })
}
