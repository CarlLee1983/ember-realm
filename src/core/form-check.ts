import type { FormRules, Forms } from '../data/forms'
import type { Items } from '../data/items'
import type { Skills } from '../data/skills'

const positiveInteger = (value: number) => Number.isInteger(value) && value >= 1

interface FormData {
  readonly forms: Forms
  readonly rules: FormRules
  readonly skills: Skills
  readonly items: Items
}

/**
 * 開局檢查形態資料：階對應的最低等級要從 1 級起嚴格遞增；每個形態有美術 id、至少一個可用武器類別、數字修正有限，變身階（有的話）在階表內，
 * 替換規則列的技能存在；進入形態的技能與變身卷軸引用的形態、階與持續時間要合法；不合就丟例外。
 */
export function checkFormData({ forms, rules, skills, items }: FormData): void {
  const { tierMinLevels } = rules
  if (tierMinLevels[0] !== 1 || !tierMinLevels.every((level, index) => positiveInteger(level) && (index === 0 || level > (tierMinLevels[index - 1] ?? 0)))) throw new Error('變身階的最低角色等級要從 1 級起嚴格遞增的正整數')
  for (const [id, form] of Object.entries(forms)) {
    const { tier, art, modifiers, weaponClasses, skillRule } = form
    if (tier !== undefined && !(positiveInteger(tier) && tier <= tierMinLevels.length)) throw new Error(`形態的變身階要在階表內：${id}`)
    if (art === '') throw new Error(`形態要有美術 id：${id}`)
    if (weaponClasses.length === 0) throw new Error(`形態要至少有一個可用武器類別：${id}`)
    if (Object.values(modifiers).some(value => !Number.isFinite(value))) throw new Error(`形態的修正要是有限的數字：${id}`)
    if (skillRule.kind === 'replace') {
      for (const skillId of skillRule.skillIds) if (!skills[skillId]) throw new Error(`形態的替換技能不存在：${id} → ${skillId}`)
    }
  }
  for (const [id, { effect }] of Object.entries(skills)) {
    if (effect.kind !== 'enter-form') continue
    if (!forms[effect.formId]) throw new Error(`進入形態的技能引用了未知的形態：${id} → ${effect.formId}`)
    if (!positiveInteger(effect.durationMs)) throw new Error(`進入形態的持續時間要是正整數（毫秒）：${id}`)
  }
  for (const [id, { use }] of Object.entries(items)) {
    if (use?.kind !== 'transform') continue
    if (!(positiveInteger(use.tier) && use.tier <= tierMinLevels.length)) throw new Error(`變身卷軸的階要在階表內：${id}`)
    if (!positiveInteger(use.durationMs)) throw new Error(`變身卷軸的持續時間要是正整數（毫秒）：${id}`)
  }
}
