import type { DamageClass } from '../data/weapons'
import type { FormDef, FormModifiers, FormSkillRule } from '../data/forms'

/** 形態修正的顯示順序、名稱與單位：攻擊百分比與速度通道的百分點寫 %，其餘是固定值。 */
const modifierRows: readonly (readonly [keyof FormModifiers, string, string])[] = [
  ['attackPercent', '攻擊', '%'],
  ['attackSpeed', '攻速', '%'],
  ['moveSpeed', '移速', '%'],
  ['defense', '防禦', ''],
  ['hpMax', '最大 HP', ''],
  ['hit', '命中', ''],
  ['dodge', '迴避', ''],
]

/** 形態給的修正，例如「攻擊 +10%、攻速 +15%」；數值直接取形態資料，畫面不換算。 */
export function describeModifiers(modifiers: FormModifiers): string {
  return modifierRows.flatMap(([key, label, unit]) => (modifiers[key] === undefined ? [] : [`${label} ${modifiers[key] > 0 ? '+' : ''}${modifiers[key]}${unit}`])).join('、')
}

const damageClassLabels: Readonly<Record<DamageClass, string>> = { melee: '近戰', ranged: '遠程' }

/** 形態的技能集規則說明：封鎖、保留、替換各一句。 */
function describeSkillRule(rule: FormSkillRule['kind']): string {
  return skillRuleLabels[rule]
}

const skillRuleLabels: Readonly<Record<FormSkillRule['kind'], string>> = {
  block: '變身期間封鎖職業技能（藥水與卷軸照常）',
  keep: '保留職業技能',
  replace: '快捷欄改放形態的技能（存檔的快捷欄不動）',
}

/** 變身卷軸選單一列的說明：階數、修正、可用武器類別與技能集規則。 */
export function describeForm(form: Pick<FormDef, 'tier' | 'modifiers' | 'weaponClasses' | 'skillRule'>): { readonly tier: string; readonly modifiers: string; readonly weapons: string; readonly rule: string } {
  return {
    tier: form.tier === undefined ? '覺醒' : `階 ${form.tier}`,
    modifiers: describeModifiers(form.modifiers) || '沒有修正',
    weapons: `可用武器：${form.weaponClasses.map(damageClass => damageClassLabels[damageClass]).join('、')}`,
    rule: describeSkillRule(form.skillRule.kind),
  }
}
