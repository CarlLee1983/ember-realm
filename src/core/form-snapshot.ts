import type { FormModifiers } from '../data/forms'
import type { DamageClass } from '../data/weapons'
import { freezeDeep } from './events'
import { activeForm } from './form-gear'
import type { Session } from './session'

/** 目前形態的快照：美術借用的怪物種類 id、修正、可用武器類別、技能集規則（replace 帶替換的技能 id）與剩餘毫秒。 */
export interface FormSnapshot {
  readonly id: string
  readonly name: string
  /** 變身階；職業覺醒形態沒有（null）。 */
  readonly tier: number | null
  readonly art: string
  readonly modifiers: FormModifiers
  readonly weaponClasses: readonly DamageClass[]
  readonly skillRule: 'block' | 'keep' | 'replace'
  readonly replacementSkillIds: readonly string[]
  readonly remainingMs: number
}

export function formSnapshot(s: Session): FormSnapshot | null {
  const form = activeForm(s)
  if (!form) return null
  const { name, tier, art, modifiers, weaponClasses, skillRule } = form.def
  return freezeDeep({
    id: form.id,
    name,
    tier: tier ?? null,
    art,
    modifiers: { ...modifiers },
    weaponClasses: [...weaponClasses],
    skillRule: skillRule.kind,
    replacementSkillIds: skillRule.kind === 'replace' ? [...skillRule.skillIds] : [],
    remainingMs: form.endsAt - s.timeMs,
  })
}
