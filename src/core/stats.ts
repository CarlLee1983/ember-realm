import { defenseRules } from '../data/combat'
import { growthRules, attributeBreakpoints, attributeKeys, derivedStatKeys, type AttributeKey, type Attributes, type Breakpoints, type DerivedStatKey } from '../data/character'
import type { ClassDef } from '../data/classes'

export { attributeKeys, derivedStatKeys, type AttributeKey, type Attributes, type DerivedStatKey }

export type DerivedStats = Readonly<Record<DerivedStatKey, number>>

export function sumOf(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/** 以鍵陣列建出每個鍵都有值的物件；Object.fromEntries 丟失鍵型別，轉型只在這一處。 */
function mapKeys<Key extends string>(keys: readonly Key[], valueOf: (key: Key) => number): Readonly<Record<Key, number>> {
  return Object.fromEntries(keys.map(key => [key, valueOf(key)])) as Record<Key, number>
}

export function mapAttributes(valueOf: (key: AttributeKey) => number): Attributes {
  return mapKeys(attributeKeys, valueOf)
}

/** 階梯表查值：取屬性值已達到的最後一個斷點的累計加成，未達第一個斷點為 0。 */
export function stepValue(table: Breakpoints | undefined, value: number): number {
  return table?.filter(([from]) => value >= from).at(-1)?.[1] ?? 0
}

/** 屬性的下一個門檻：到 at 這個屬性值，stats 裡的衍生數值（或 HP／MP 每級成長）會變動。 */
export interface Threshold {
  readonly at: number
  readonly stats: readonly DerivedStatKey[]
}

/** 屬性影響的所有階梯表：各衍生數值的加成表，加上體質的 HP 每級成長與精神的 MP 每級成長。 */
function tablesOf(attribute: AttributeKey, classDef: ClassDef): { stat: DerivedStatKey; table: Breakpoints }[] {
  const tables = derivedStatKeys.flatMap(stat => {
    if (classDef.expeditionCarry && stat === 'carryCapacity') return []
    const table = attributeBreakpoints[attribute][stat]
    return table ? [{ stat, table }] : []
  })
  if (attribute === 'con') tables.push({ stat: 'hpMax', table: classDef.hpGrowth })
  if (attribute === 'spi') tables.push({ stat: 'mpMax', table: classDef.mpGrowth })
  return tables
}

/** 屬性值 value 之後最近一個真的會讓數值變動的門檻（累計加成不變的斷點不算）；沒有就回傳 null。畫面標示「還差幾點」用它，不自己讀表。 */
export function nextThreshold(attribute: AttributeKey, current: number | Attributes, classDef: ClassDef): Threshold | null {
  const value = typeof current === 'number' ? current : current[attribute]
  const upcoming = tablesOf(attribute, classDef).flatMap(({ stat, table }) => {
    const current = stepValue(table, value)
    const next = table.find(([from, bonus]) => from > value && bonus !== current)
    return next ? [{ stat, at: next[0] }] : []
  })
  if (classDef.expeditionCarry && (attribute === 'str' || attribute === 'con')) {
    const other = attribute === 'str' ? 'con' : 'str'
    const partner = typeof current === 'number' ? classDef.attributes[other] : current[other]
    const at = value + 2 - (value + partner) % 2
    if (at <= growthRules.attributeHardCap) upcoming.push({ stat: 'carryCapacity', at })
  }
  if (upcoming.length === 0) return null
  const at = Math.min(...upcoming.map(entry => entry.at))
  const changing = upcoming.filter(entry => entry.at === at).map(entry => entry.stat)
  return { at, stats: derivedStatKeys.filter(stat => changing.includes(stat)) }
}

/**
 * 衍生數值 = 職業基礎值 + 等級項（命中類的每級加成、HP／MP 的每級成長）+ 各屬性的階梯加成 + 裝備與增益加成；百分比減傷各來源相加後夾在上限。
 * 建角預覽、配點預覽與核心共用同一份，畫面不重寫公式；HP／MP 成長依目前屬性查表，不抽亂數。
 */
export function deriveStats(attributes: Attributes, level: number, classDef: ClassDef, bonuses: Partial<DerivedStats> = {}): DerivedStats {
  const perLevel = level - 1
  const levelTerms: Partial<Record<DerivedStatKey, number>> = {
    meleeHit: level * classDef.hitPerLevel,
    rangedHit: level * classDef.hitPerLevel,
    hpMax: perLevel * stepValue(classDef.hpGrowth, attributes.con),
    mpMax: perLevel * stepValue(classDef.mpGrowth, attributes.spi),
  }
  const fromAttributes = (key: DerivedStatKey) => {
    if (key === 'carryCapacity' && classDef.expeditionCarry) return 380 + 12 * Math.floor((attributes.str + attributes.con) / 2)
    return sumOf(attributeKeys.map(attribute => stepValue(attributeBreakpoints[attribute][key], attributes[attribute])))
  }
  const stats = mapKeys(derivedStatKeys, key => classDef.base[key] + (levelTerms[key] ?? 0) + fromAttributes(key) + (bonuses[key] ?? 0))
  return { ...stats, damageReduction: Math.min(defenseRules.damageReductionCap, stats.damageReduction) }
}
