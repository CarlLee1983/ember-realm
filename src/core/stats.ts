import { attributeBreakpoints, attributeKeys, derivedStatKeys, type AttributeKey, type Attributes, type Breakpoints, type DerivedStatKey } from '../data/character'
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

/**
 * 衍生數值 = 職業基礎值 + 等級項（命中類的每級加成、HP／MP 的每級成長）+ 各屬性的階梯加成 + 裝備與增益加成。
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
  const fromAttributes = (key: DerivedStatKey) => sumOf(attributeKeys.map(attribute => stepValue(attributeBreakpoints[attribute][key], attributes[attribute])))
  return mapKeys(derivedStatKeys, key => classDef.base[key] + (levelTerms[key] ?? 0) + fromAttributes(key) + (bonuses[key] ?? 0))
}
