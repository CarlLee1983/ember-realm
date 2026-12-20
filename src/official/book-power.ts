import { effectiveBonuses, enhanceClassOf, safeLevelOf } from '../core/enhancement'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items, type BonusKey } from '../data/items'
import { bonusLabels } from '../render/overlay/labels'

const rules = { items, slots: equipmentSlots, enhancement: enhancementData }

export function gearPower(itemId: string) {
  if (!enhanceClassOf(rules, itemId)) return null
  const safeLevel = safeLevelOf(rules, itemId)
  if (safeLevel === null) return null
  const levels = Array.from({ length: enhancementData.maxLevel + 1 }, (_, enhancement) =>
    effectiveBonuses(rules, { itemId, enhancement }))
  // 從實際變動的屬性取得欄名，讓法杖與燈杖各自沿用遊戲的規則。
  const last = levels[enhancementData.maxLevel]
  const key = (Object.keys(last) as BonusKey[]).find(k => last[k] !== levels[0][k])
  if (!key) return null
  return {
    label: bonusLabels[key],
    safeLevel,
    values: levels.map(level => level[key] ?? 0),
  }
}
