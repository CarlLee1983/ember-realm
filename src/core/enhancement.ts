import type { EnhancementData } from '../data/enhancement'
import type { EnhanceClass, EquipmentSlots } from '../data/equipment'
import type { StatBonuses } from '../data/items'
import type { WeaponTypes } from '../data/weapons'
import { isStackable, itemInfo, type ItemInfo, type ItemInstance, type Items } from './items'

/** no-scroll：不是強化卷軸（或背包裡沒有）；no-target：目標不存在；not-enhanceable：這件不能強化；scroll-mismatch：卷軸類別與目標不符；max-enhancement：已到強化上限。 */
export type EnhanceRejection = 'no-scroll' | 'no-target' | 'not-enhanceable' | 'scroll-mismatch' | 'max-enhancement'

/** 強化預覽：可以強化時給出目標階、是否在安全線內、成功率（安全為 1）與成功時可能的加幅與機率（熾燃夾在上限內、相同加幅已合併）；不行時給拒絕原因。 */
export type EnhancePreview =
  | {
      readonly ok: true
      readonly level: number
      readonly nextLevel: number
      readonly safe: boolean
      readonly successRate: number
      readonly gains: readonly { readonly gain: number; readonly chance: number }[]
    }
  | { readonly ok: false; readonly reason: Exclude<EnhanceRejection, 'no-target'> }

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

/** 這件道具的安全線：道具資料的覆寫優先，否則用它的強化類別的安全線；不可強化為 null。 */
export function safeLevelOf(rules: EnhancementRules, itemId: string): number | null {
  const enhanceClass = enhanceClassOf(rules, itemId)
  return enhanceClass === null ? null : (rules.items[itemId]?.safeLevel ?? rules.enhancement.classes[enhanceClass].safeLevel)
}

/**
 * 某件實例對某張卷軸的強化預覽（不改狀態）：卷軸不是強化卷軸、實例不可強化、類別不符、已到上限依序拒絕；
 * 目標階 = 目前階 + 1，不超過安全線必成功，過線查成功率表。畫面與 balance-bot 用它，不重算規則。
 */
export function previewEnhance(rules: EnhancementRules, { itemId, enhancement }: ItemInstance, scrollId: string): EnhancePreview {
  const scroll = itemInfo(rules.items, scrollId)
  const safeLevel = safeLevelOf(rules, itemId)
  const { maxLevel, successRates, blazeWeights } = rules.enhancement
  if (scroll?.enhanceClass === undefined) return { ok: false, reason: 'no-scroll' }
  if (safeLevel === null) return { ok: false, reason: 'not-enhanceable' }
  if (enhanceClassOf(rules, itemId) !== scroll.enhanceClass) return { ok: false, reason: 'scroll-mismatch' }
  if (enhancement >= maxLevel) return { ok: false, reason: 'max-enhancement' }
  const nextLevel = enhancement + 1
  const safe = nextLevel <= safeLevel
  const rate = safe ? 1 : successRates[nextLevel]
  if (rate === undefined) throw new Error(`強化成功率缺漏：+${nextLevel}`)
  const total = blazeWeights.reduce((sum, weight) => sum + weight, 0)
  const gains = new Map<number, number>()
  for (const [at, weight] of (scroll.blaze === true ? blazeWeights : [1]).entries()) {
    const gain = Math.min(at + 1, maxLevel - enhancement)
    gains.set(gain, (gains.get(gain) ?? 0) + (scroll.blaze === true ? weight / total : 1))
  }
  return { ok: true, level: enhancement, nextLevel, safe, successRate: rate, gains: [...gains].map(([gain, chance]) => ({ gain, chance })) }
}

/** 熾燃卷軸成功時加幾階：依權重表用一個亂數抽 1 起算的加幅（不夾上限）。 */
export function blazeGain({ blazeWeights }: EnhancementData, roll: number): number {
  const point = roll * blazeWeights.reduce((sum, weight) => sum + weight, 0)
  let passed = 0
  for (const [at, weight] of blazeWeights.entries()) {
    passed += weight
    if (point < passed) return at + 1
  }
  return blazeWeights.length
}

/** 實例的有效加成：道具資料的加成加上該階的累計加成（武器類型可覆寫每階給哪一項）。重量、賣價與掉率不看強化階。 */
export function effectiveBonuses(rules: EnhancementRules, { itemId, enhancement }: ItemInstance): StatBonuses {
  const base = rules.items[itemId]?.bonuses ?? {}
  const enhanceClass = enhanceClassOf(rules, itemId)
  if (enhancement === 0 || enhanceClass === null) return { ...base }
  const { perLevel, weaponTypeBonus, cumulativeLevels } = rules.enhancement.classes[enhanceClass]
  const weaponType = rules.items[itemId]?.weaponType
  const { key, amount } = (weaponType === undefined ? undefined : weaponTypeBonus?.[weaponType]) ?? perLevel
  return { ...base, [key]: (base[key] ?? 0) + amount * (cumulativeLevels?.[enhancement] ?? enhancement) }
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

/** 開局檢查強化資料：階數與安全線、累計表、武器類型覆寫、安全線之後每階的成功率（0 到 1 之間且遞減）與熾燃權重；不合就丟例外。 */
export function checkEnhancementData(rules: EnhancementRules, weaponTypes: WeaponTypes): void {
  const { maxLevel, classes: byClass, successRates, blazeWeights } = rules.enhancement
  if (!Number.isInteger(maxLevel) || maxLevel < 1) throw new Error(`強化階上限不對：${maxLevel}`)
  for (const [enhanceClass, { safeLevel, perLevel, cumulativeLevels, weaponTypeBonus = {} }] of Object.entries(byClass)) {
    if (!Number.isInteger(safeLevel) || safeLevel < 0 || safeLevel > maxLevel) throw new Error(`安全線不在 0 到上限之間：${enhanceClass} → ${safeLevel}`)
    if (cumulativeLevels !== undefined) {
      if (cumulativeLevels[0] !== 0) throw new Error(`強化累計表要從 0 開始：${enhanceClass}`)
      for (let level = 1; level <= maxLevel; level += 1) {
        const value = cumulativeLevels[level]
        if (!Number.isInteger(value) || value <= cumulativeLevels[level - 1]) throw new Error(`強化累計表缺漏或不是遞增整數：${enhanceClass} +${level}`)
      }
    }
    if (perLevel.amount <= 0) throw new Error(`每階加成要是正數：${enhanceClass}`)
    for (const [type, { amount }] of Object.entries(weaponTypeBonus)) {
      if (!weaponTypes[type] || amount <= 0) throw new Error(`武器類型的每階加成不對：${enhanceClass} → ${type}`)
    }
  }
  const lowest = Math.min(...Object.values(byClass).map(({ safeLevel }) => safeLevel), ...Object.values(rules.items).flatMap(({ safeLevel }) => (safeLevel === undefined ? [] : [safeLevel])))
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
  for (const [id, { use }] of Object.entries(rules.items)) if (use?.kind === 'enhance' && !byClass[use.enhanceClass]) throw new Error(`強化卷軸的類別沒有資料：${id}`)
  for (const slot of rules.slots) if (slot.enhanceClass !== null && !byClass[slot.enhanceClass]) throw new Error(`欄位的強化類別沒有資料：${slot.id}`)
}
