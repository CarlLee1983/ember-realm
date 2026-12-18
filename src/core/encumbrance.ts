import { encumbranceRules } from '../data/character'

/**
 * 負重四階（見 GLOSSARY「負重」），效果累計：heavy 停止自然回復；overloaded 再加不能攻擊與施法；
 * full 再加不能撿取物品、買入、領取。階數只由重量與上限的比例推導，不存檔。
 */
export type LoadBand = 'normal' | 'heavy' | 'overloaded' | 'full'

export const expeditionLoadPercent = { heavy: 50, overloaded: 83 } as const

export function loadBand(weight: number, capacity: number, expeditionCarry = false): LoadBand {
  if (weight === 0) return 'normal'
  if (weight >= capacity) return 'full'
  if (expeditionCarry) {
    // 總重量精確到 0.01，換成整數後比較，避免 83% 邊界的浮點誤差。
    const hundredths = Math.round(weight * 100)
    if (hundredths >= capacity * expeditionLoadPercent.overloaded) return 'overloaded'
    return hundredths >= capacity * expeditionLoadPercent.heavy ? 'heavy' : 'normal'
  }
  if (weight > capacity * encumbranceRules.overloadedAbove) return 'overloaded'
  return weight > capacity * encumbranceRules.heavyAbove ? 'heavy' : 'normal'
}

/** 超重以上不能自己出手（攻擊、技能）；逃生與補給類動作不受影響。 */
export function blocksActing(band: LoadBand): boolean {
  return band === 'overloaded' || band === 'full'
}

/** 撿起重 added 的東西後仍不超過上限。 */
export function canCarry(weight: number, added: number, capacity: number): boolean {
  return weight + added <= capacity
}
