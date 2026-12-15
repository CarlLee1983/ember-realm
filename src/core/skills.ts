import type { ClassDef } from '../data/classes'
import { deriveStats, type Attributes, type DerivedStats } from './character'
import type { BuffEffect, SkillDef, Skills } from '../data/skills'

export { type BuffEffect, type ReactionEffect, type ShieldEffect, type SkillDef, type Skills, type StatusEffect, type StrikeEffect, type TargetShape } from '../data/skills'

/** 生效中的增益；冷卻與增益都不存檔，重新載入視同結束。 */
export interface ActiveBuff {
  readonly skillId: string
  readonly name: string
  readonly effect: BuffEffect
  /** 結束的模擬時間（毫秒）。 */
  readonly endsAt: number
}

export interface SkillSnapshot {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly mpCost: number
  readonly cooldownMs: number
  readonly cooldownRemainingMs: number
}

export interface BuffSnapshot {
  readonly skillId: string
  readonly name: string
  readonly remainingMs: number
}

/**
 * 出手檢查（src/core/firing.ts）的拒絕原因：weapon-mismatch 手上武器不是技能要求的類型、no-ammo 沒有或不夠彈藥、
 * no-target-in-range 沒有目標或目標超出射程、no-line-of-sight 視線被擋。
 */
export type FireRejection = 'weapon-mismatch' | 'no-ammo' | 'no-target-in-range' | 'no-line-of-sight'

/** controlled：被暈眩、束縛、冰凍或睡眠，什麼技能都不能用；silenced：被沉默，法術不能用（技藝照常）。 */
export type CastRejection = 'controlled' | 'silenced'

export type SkillRejection = 'on-cooldown' | 'not-enough-mp' | CastRejection | FireRejection

/** 冷卻與 MP 的檢查；目標要不要檢查看技能種類，由呼叫端處理。readyAt 是冷卻結束的模擬時間。 */
export function checkSkillUse(skill: SkillDef, mp: number, readyAt: number, now: number): 'on-cooldown' | 'not-enough-mp' | null {
  if (now < readyAt) return 'on-cooldown'
  return mp < skill.mpCost ? 'not-enough-mp' : null
}

export function skillSnapshot(id: string, skill: SkillDef, readyAt: number, now: number): SkillSnapshot {
  const { name, description, mpCost, cooldownMs } = skill
  return Object.freeze({ id, name, description, mpCost, cooldownMs, cooldownRemainingMs: Math.max(0, readyAt - now) })
}

/** 已學會的技能與各自的冷卻，依學會的順序。 */
export function skillSnapshots(skills: Skills, learned: readonly string[], cooldowns: Readonly<Record<string, number>>, now: number): readonly SkillSnapshot[] {
  return Object.freeze(learned.flatMap(id => (skills[id] ? [skillSnapshot(id, skills[id], cooldowns[id] ?? 0, now)] : [])))
}

export function buffSnapshots(buffs: readonly ActiveBuff[], now: number): readonly BuffSnapshot[] {
  return Object.freeze(buffs.map(({ skillId, name, endsAt }) => Object.freeze({ skillId, name, remainingMs: endsAt - now })))
}

/** 裝備加成再加上增益；近戰傷害的百分比以含裝備的近戰傷害計算，無條件捨去。 */
export function buffedBonuses(equipment: Partial<DerivedStats>, buffs: readonly ActiveBuff[], attributes: Attributes, level: number, classDef: ClassDef): Partial<DerivedStats> {
  if (buffs.length === 0) return equipment
  const sumOf = (valueOf: (effect: BuffEffect) => number) => buffs.reduce((total, { effect }) => total + valueOf(effect), 0)
  const base = deriveStats(attributes, level, classDef, equipment)
  return {
    ...equipment,
    meleeDamage: (equipment.meleeDamage ?? 0) + Math.floor((base.meleeDamage * sumOf(effect => effect.meleeDamagePercent ?? 0)) / 100),
    defense: (equipment.defense ?? 0) + sumOf(effect => effect.defenseBonus ?? 0),
    attackSpeed: (equipment.attackSpeed ?? 0) + sumOf(effect => effect.attackSpeedBonus ?? 0),
    moveSpeed: (equipment.moveSpeed ?? 0) + sumOf(effect => effect.moveSpeedBonus ?? 0),
    damageReduction: (equipment.damageReduction ?? 0) + sumOf(effect => effect.damageReductionBonus ?? 0),
  }
}
