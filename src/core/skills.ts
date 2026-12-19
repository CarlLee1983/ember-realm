import type { ClassDef } from '../data/classes'
import { derivedStatKeys, deriveStats, mapAttributes, type Attributes, type DerivedStats, type DerivedStatKey } from './character'
import type { BuffEffect, SkillDef, Skills } from '../data/skills'
import { sumOf } from './stats'

export { type BuffEffect, type PassiveEffect, type ReactionEffect, type ShieldEffect, type SkillDef, type Skills, type StatusEffect, type StrikeEffect, type TargetShape } from '../data/skills'

export function isAimedSkill({ effect }: SkillDef): boolean {
  return effect.kind === 'strike' || effect.kind === 'magic-damage' || (effect.kind === 'status' && effect.target === 'enemy')
}

export function targetsEnemySpell(skill: SkillDef): boolean {
  return skill.spell === true && skill.shape?.kind !== 'self-circle' && isAimedSkill(skill)
}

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
 * no-target-in-range 沒有目標或目標超出射程、no-line-of-sight 視線被擋、dash-blocked 位移要有落腳處（needsRoom）而第一步就被擋住。
 */
export type FireRejection = 'weapon-mismatch' | 'no-ammo' | 'no-target-in-range' | 'no-line-of-sight' | 'dash-blocked'

/** controlled：被暈眩、束縛、冰凍或睡眠，什麼技能都不能用；silenced：被沉默，法術不能用（技藝照常）；casting：施法動作還沒結束；form-blocked：目前的形態封鎖了這個技能（見 src/data/forms.ts）；combo-insufficient：連擊層數不夠技能要求的（見 comboRules）。 */
export type CastRejection = 'controlled' | 'silenced' | 'casting' | 'overloaded' | 'form-blocked' | 'combo-insufficient'

/**
 * out-of-range：目標在射程外，而且走不到射程內看得到的格子（走得到就改成走過去再施放）；companion-slots-full：召喚要佔的名額不夠，整筆拒絕；
 * no-companions：號令與喚歸要有同伴；companion-not-found：友方技能指定的同伴不存在；target-not-attackable：號令的目標在安全區內。
 */
export type SkillRejection = 'monster-not-found' | 'on-cooldown' | 'not-enough-mp' | 'not-enough-hp' | 'passive-skill' | 'out-of-range' | 'companion-slots-full' | 'no-companions' | 'companion-not-found' | 'target-not-attackable' | CastRejection | FireRejection

/** 一次施放要付的資源檢查需要的數字：現有 MP、HP 與這個技能要耗的 HP。 */
export interface SkillBudget {
  readonly mp: number
  readonly hp: number
  readonly hpCost: number
}

/** 技能要耗的 HP：固定值加最大 HP 的百分比（無條件捨去）；沒有耗 HP 為 0。 */
export function hpCostOf(skill: SkillDef, hpMax: number): number {
  const { amount = 0, maxHpPercent = 0 } = skill.hpCost ?? {}
  return amount + Math.floor((hpMax * maxHpPercent) / 100)
}

/** 冷卻、MP 與 HP 的檢查（HP 不夠「消耗 + 1」就拒絕，技能不會把自己殺死）；目標要不要檢查看技能種類，由呼叫端處理。readyAt 是冷卻結束的模擬時間。 */
export function checkSkillUse(skill: SkillDef, { mp, hp, hpCost }: SkillBudget, readyAt: number, now: number): 'on-cooldown' | 'not-enough-mp' | 'not-enough-hp' | null {
  if (now < readyAt) return 'on-cooldown'
  if (mp < skill.mpCost) return 'not-enough-mp'
  return hpCost > 0 && hp <= hpCost ? 'not-enough-hp' : null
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

/** 增益直接加的屬性點（臨時屬性）：加在屬性上，之後才查斷點表；不受硬上限約束、不存檔。 */
export function buffedAttributes(attributes: Attributes, buffs: readonly ActiveBuff[]): Attributes {
  if (buffs.every(({ effect }) => effect.attributes === undefined)) return attributes
  return mapAttributes(key => attributes[key] + sumOf(buffs.map(({ effect }) => effect.attributes?.[key] ?? 0)))
}

/**
 * 裝備加成再加上增益；近戰傷害的百分比以含裝備的近戰傷害計算，無條件捨去。
 * attributes 是已含臨時屬性的屬性（見 buffedAttributes）。
 * formAttackPercent 是形態的攻擊百分比：與增益的百分比同池相加（避免互相相乘），近戰傷害與遠程傷害各自以含裝備的傷害計算。
 */
export function buffedBonuses(equipment: Partial<DerivedStats>, buffs: readonly ActiveBuff[], attributes: Attributes, level: number, classDef: ClassDef, formAttackPercent = 0): Partial<DerivedStats> {
  if (buffs.length === 0 && formAttackPercent === 0) return equipment
  const base = deriveStats(attributes, level, classDef, equipment)
  const totals: Partial<Record<DerivedStatKey, number>> = { ...equipment }
  for (const { effect } of buffs) {
    for (const key of derivedStatKeys) {
      const value = effect.bonuses?.[key]
      if (value !== undefined) totals[key] = (totals[key] ?? 0) + value
    }
  }
  const percent = sumOf(buffs.map(({ effect }) => effect.meleeDamagePercent ?? 0)) + formAttackPercent
  const ranged = formAttackPercent === 0 ? {} : { rangedDamage: (totals.rangedDamage ?? 0) + Math.floor((base.rangedDamage * formAttackPercent) / 100) }
  return { ...totals, ...ranged, meleeDamage: (totals.meleeDamage ?? 0) + Math.floor((base.meleeDamage * percent) / 100) }
}
