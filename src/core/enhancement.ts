import type { EnhancementData } from '../data/enhancement'
import type { EnhanceClass, EquipmentSlots } from '../data/equipment'
import type { StatBonuses } from '../data/items'
import type { WeaponTypes } from '../data/weapons'
import { isStackable, itemInfo, type ItemInfo, type ItemInstance, type Items } from './items'

/** 強化規則要查的資料表：道具、欄位（強化類別）與強化資料。 */
export interface EnhancementRules {
  readonly items: Items
  readonly slots: EquipmentSlots
  readonly enhancement: EnhancementData
}

/** 這件道具屬於哪個強化類別（由它穿的欄位決定）；堆疊型、不可強化的欄位或資料表沒有的道具為 null。 */
export function enhanceClassOf({ items, slots }: Pick<EnhancementRules, 'items' | 'slots'>, itemId: string): EnhanceClass | null {
  const def = items[itemId]
  if (!def || isStackable(def.kind)) return null
  return slots.find(slot => slot.id === def.slot)?.enhanceClass ?? null
}

/** 實例的有效加成：道具資料的加成加上強化階乘以每階給的加成（武器類型可覆寫每階給哪一項）。重量、賣價與掉率不看強化階。 */
export function effectiveBonuses(rules: EnhancementRules, { itemId, enhancement }: ItemInstance): StatBonuses {
  const base = rules.items[itemId]?.bonuses ?? {}
  const enhanceClass = enhanceClassOf(rules, itemId)
  if (enhancement === 0 || enhanceClass === null) return { ...base }
  const { perLevel, weaponTypeBonus } = rules.enhancement.classes[enhanceClass]
  const weaponType = rules.items[itemId]?.weaponType
  const { key, amount } = (weaponType === undefined ? undefined : weaponTypeBonus?.[weaponType]) ?? perLevel
  return { ...base, [key]: (base[key] ?? 0) + amount * enhancement }
}

/** 實例的道具資料（含強化階與有效加成），快照、事件與背包比較用；資料表沒有這個道具時為 null。 */
export function instanceInfo(rules: EnhancementRules, instance: ItemInstance): ItemInfo | null {
  const info = itemInfo(rules.items, instance.itemId)
  return info && { ...info, enhancement: instance.enhancement, bonuses: effectiveBonuses(rules, instance) }
}

/** 載入存檔時把強化階夾回合法值：超過資料上限夾到上限，掛在堆疊型或不可強化的道具上歸零（資料調整不該讓存檔壞掉）。 */
export function legalEnhancement(rules: EnhancementRules, { itemId, enhancement }: ItemInstance): number {
  return enhanceClassOf(rules, itemId) === null ? 0 : Math.min(enhancement, rules.enhancement.maxLevel)
}

/** 開局檢查強化資料：階數與安全線、武器類型覆寫、安全線之後每階的成功率（0 到 1 之間且遞減）與熾燃權重；不合就丟例外。 */
export function checkEnhancementData(rules: EnhancementRules, weaponTypes: WeaponTypes): void {
  const { maxLevel, classes: byClass, successRates, blazeWeights } = rules.enhancement
  if (!Number.isInteger(maxLevel) || maxLevel < 1) throw new Error(`強化階上限不對：${maxLevel}`)
  for (const [enhanceClass, { safeLevel, perLevel, weaponTypeBonus = {} }] of Object.entries(byClass)) {
    if (!Number.isInteger(safeLevel) || safeLevel < 0 || safeLevel > maxLevel) throw new Error(`安全線不在 0 到上限之間：${enhanceClass} → ${safeLevel}`)
    if (perLevel.amount <= 0) throw new Error(`每階加成要是正數：${enhanceClass}`)
    for (const [type, { amount }] of Object.entries(weaponTypeBonus)) {
      if (!weaponTypes[type] || amount <= 0) throw new Error(`武器類型的每階加成不對：${enhanceClass} → ${type}`)
    }
  }
  const lowest = Math.min(...Object.values(byClass).map(({ safeLevel }) => safeLevel))
  let previous = 1
  for (let level = lowest + 1; level <= maxLevel; level += 1) {
    const rate = successRates[level]
    if (rate === undefined || rate <= 0 || rate >= previous) throw new Error(`強化成功率缺漏或沒有遞減：+${level}`)
    previous = rate
  }
  if (blazeWeights.length === 0 || blazeWeights.some(weight => !(weight > 0))) throw new Error('熾燃權重要是正數')
  for (const [id, { safeLevel }] of Object.entries(rules.items)) {
    if (safeLevel !== undefined && (!Number.isInteger(safeLevel) || safeLevel < 0 || safeLevel > maxLevel)) throw new Error(`道具的安全線不在 0 到上限之間：${id}`)
  }
  for (const slot of rules.slots) if (slot.enhanceClass !== null && !byClass[slot.enhanceClass]) throw new Error(`欄位的強化類別沒有資料：${slot.id}`)
}
