import type { CompanionSlotRules } from '../data/companions'
import { learnedPassives } from './passives'
import { classOf, type Session } from './session'

/** 角色等級到 level 時的名額總額：基本名額依等級查表，加上職業與統御的加成（bonus），夾在硬上限以內。畫面預覽與核心共用。 */
export function companionSlotTotal(rules: CompanionSlotRules, level: number, bonus = 0): number {
  const base = rules.table.filter(step => level >= step.fromLevel).at(-1)?.slots ?? 0
  return Math.min(rules.hardCap, base + bonus)
}

/** 已用名額：現存同伴（含待生成）各自佔用格數的總和；召喚物與傭兵共用同一池。 */
function companionSlotsUsed(companions: readonly { readonly kindData: { readonly slots: number } }[]): number {
  return companions.reduce((total, { kindData }) => total + kindData.slots, 0)
}

export interface CompanionSlots {
  readonly used: number
  readonly total: number
}

/** 學會的被動給的名額（統御）；不看條件。 */
const passiveSlots = (s: Session): number => learnedPassives(s.skills, s.learned).reduce((total, passive) => total + (passive.companionSlots ?? 0), 0)

/** 目前的名額：總額看角色等級、職業加成與學會的被動（統御），建角前是 0。 */
export function companionSlotsOf(s: Session): CompanionSlots {
  const { character } = s
  return { used: companionSlotsUsed(s.companions), total: character ? companionSlotTotal(s.companionSlotRules, character.level, (classOf(s, character).companionSlotBonus ?? 0) + passiveSlots(s)) : 0 }
}
