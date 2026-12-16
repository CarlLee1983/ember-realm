import type { FormDef, FormModifiers, FormRules, Forms, FormSkillRule } from '../data/forms'
import type { SkillDef } from '../data/skills'
import { weaponSlotId } from '../data/equipment'
import { weaponProfile, type WeaponProfile } from './equipment'
import type { InventoryState } from './inventory'
import type { DerivedStatKey, DerivedStats } from './stats'
import type { Session } from './session'
import type { StatusEntry } from './status'

/** 玩家身上生效中的形態：id、資料與結束的模擬時間（毫秒）。 */
export interface ActiveForm {
  readonly id: string
  readonly def: FormDef
  readonly endsAt: number
}

/** 變身卷軸選單裡的一個形態：id 加形態資料。 */
export type SelectableForm = FormDef & { readonly id: string }

/** 目前的形態（同時只有一個）；沒有形態、或狀態裡的形態 id 資料表沒有就是 null。 */
export function activeForm(s: Pick<Session, 'playerStatus' | 'forms'>): ActiveForm | null {
  const entry = s.playerStatus.entries.find(other => other.kind === 'form')
  const def = entry?.formId === undefined ? undefined : s.forms[entry.formId]
  return entry?.formId !== undefined && def ? { id: entry.formId, def, endsAt: entry.endsAt } : null
}

/** 玩家身上的形態狀態條目（開始形態與載入存檔共用）：從 timeMs 起算持續 durationMs。 */
export function formEntry(formId: string, timeMs: number, durationMs: number): StatusEntry {
  return { kind: 'form', strength: 0, stacks: 1, endsAt: timeMs + durationMs, nextTickAt: 0, formId }
}

/**
 * 形態下實際計入的裝備：手上武器的傷害類別不在形態的可用武器類別內，武器那一格視同空著（武器加成不算、出手視為徒手），防具照算；
 * 身上與背包的東西都不動。沒有形態或武器可用就原樣回傳。
 */
export function wornGear(s: Pick<Session, 'playerStatus' | 'forms' | 'gear'>, inventory: InventoryState): InventoryState {
  const form = activeForm(s)
  if (!form) return inventory
  const weapon = weaponProfile(inventory, s.gear)
  if (weapon.typeId === null || form.def.weaponClasses.includes(weapon.damageClass)) return inventory
  return { ...inventory, equipment: { ...inventory.equipment, [weaponSlotId]: (inventory.equipment[weaponSlotId] ?? []).map(() => null) } }
}

/** 玩家目前的出手方式：身上的武器經過形態的武器類別限制（見 wornGear）。 */
export function playerWeapon(s: Pick<Session, 'playerStatus' | 'forms' | 'gear' | 'inventory'>): WeaponProfile {
  return weaponProfile(wornGear(s, s.inventory), s.gear)
}

/**
 * 技能被形態封鎖嗎：block 擋掉全部職業技能，replace 只放行它列的替換技能；keep 不擋。進入形態的技能不受約束（取代動作，見 GLOSSARY「形態」）。
 */
export function skillBlockedByForm(rule: FormSkillRule, skillId: string, skill: SkillDef): boolean {
  if (skill.effect.kind === 'enter-form') return false
  if (rule.kind === 'block') return true
  return rule.kind === 'replace' && !rule.skillIds.includes(skillId)
}

/** 形態「替換」快捷欄時，第 slot 格的技能格實際施放的技能 id；沒有替換（沒形態或規則不是 replace）或形態沒列這一格就原樣回傳。 */
export function replacedSkillId(form: ActiveForm | null, slot: number, skillId: string): string {
  const { skillRule } = form?.def ?? {}
  return skillRule?.kind === 'replace' ? (skillRule.skillIds[slot] ?? skillId) : skillId
}

/** 把形態的固定值與速度修正併進加成：防禦、最大 HP、命中（近戰與遠程）、迴避，與速度通道上的攻擊速度、移動速度；攻擊百分比不在這裡（併進增益的百分比池）。 */
export function withFormModifiers(bonuses: Partial<DerivedStats>, modifiers: FormModifiers): Partial<DerivedStats> {
  const add = (key: DerivedStatKey, value: number | undefined) => (value === undefined ? {} : { [key]: (bonuses[key] ?? 0) + value })
  return {
    ...bonuses,
    ...add('defense', modifiers.defense),
    ...add('hpMax', modifiers.hpMax),
    ...add('dodge', modifiers.dodge),
    ...add('meleeHit', modifiers.hit),
    ...add('rangedHit', modifiers.hit),
    ...add('attackSpeed', modifiers.attackSpeed),
    ...add('moveSpeed', modifiers.moveSpeed),
  }
}

/** 變身卷軸選單：變身階不高於卷軸的階、而且角色等級達到該階最低等級的形態，依資料表的順序；沒有變身階的形態（職業覺醒）不列。 */
export function selectableForms(forms: Forms, rules: FormRules, scrollTier: number, level: number): readonly SelectableForm[] {
  return Object.entries(forms)
    .filter(([, def]) => def.tier !== undefined && def.tier <= scrollTier && level >= (rules.tierMinLevels[def.tier - 1] ?? Infinity))
    .map(([id, def]) => ({ id, ...def }))
}
