import { encumbranceRules } from '../data/character'

/** 負重狀態：normal 照常；heavy（超過一半）停止自然回復；full（達到上限）不能再撿取。 */
export type LoadBand = 'normal' | 'heavy' | 'full'

export function loadBand(weight: number, capacity: number): LoadBand {
  if (weight === 0) return 'normal'
  if (weight >= capacity) return 'full'
  return weight > capacity * encumbranceRules.heavyAbove ? 'heavy' : 'normal'
}

/** 撿起重 added 的東西後仍不超過上限。 */
export function canCarry(weight: number, added: number, capacity: number): boolean {
  return weight + added <= capacity
}
