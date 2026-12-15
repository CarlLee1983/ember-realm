import { shopRules } from '../data/shop'
import { canCarry } from './encumbrance'
import { addItem, isValidQuantity, removeFromPack, totalWeight, type InventoryState, type RemovalRejection } from './inventory'
import { itemInfo, type ItemInfo, type Items } from './items'
import type { StockEntry } from './map'

export type PurchaseRejection = 'not-for-sale' | 'invalid-quantity' | 'insufficient-gold' | 'overweight'

export type Purchase =
  | { readonly ok: true; readonly inventory: InventoryState; readonly gold: number }
  | { readonly ok: false; readonly reason: PurchaseRejection }

export type Sale =
  | { readonly ok: true; readonly inventory: InventoryState; readonly gold: number }
  | { readonly ok: false; readonly reason: RemovalRejection }

/** 賣給商人的單價；畫面顯示賣價與核心結算共用。 */
export function sellPrice(item: Pick<ItemInfo, 'price'>): number {
  return Math.floor(item.price * shopRules.sellPriceRatio)
}

/** 商人這一項商品現在的單價：基準價加上「每級加價 × 最高等級」；畫面顯示價格與核心結算共用。 */
export function stockPrice({ price, levelSurcharge = 0 }: StockEntry, highestLevel: number): number {
  return price + levelSurcharge * highestLevel
}

/** 在商人的價目裡買 quantity 個，依角色目前的最高等級計價；capacity 是負重上限，買下後超過就拒絕。 */
export function buyItem(inventory: InventoryState, items: Items, stock: readonly StockEntry[], itemId: string, quantity: number, capacity: number, highestLevel: number): Purchase {
  const listing = stock.find(entry => entry.itemId === itemId)
  const info = itemInfo(items, itemId)
  if (!listing || !info) return { ok: false, reason: 'not-for-sale' }
  if (!isValidQuantity(quantity)) return { ok: false, reason: 'invalid-quantity' }
  const cost = stockPrice(listing, highestLevel) * quantity
  if (cost > inventory.gold) return { ok: false, reason: 'insufficient-gold' }
  if (!canCarry(totalWeight(inventory, items), info.weight * quantity, capacity)) return { ok: false, reason: 'overweight' }
  return { ok: true, inventory: { ...addItem(inventory, items, itemId, quantity), gold: inventory.gold - cost }, gold: cost }
}

/** 賣出價只看道具基準價，不看強化階。 */
export function sellItem(inventory: InventoryState, items: Items, itemId: string, quantity: number, enhancement = 0): Sale {
  const removed = removeFromPack(inventory, items, itemId, quantity, enhancement)
  const info = itemInfo(items, itemId)
  if (!removed.ok || !info) return removed.ok ? { ok: false, reason: 'item-not-found' } : removed
  const gold = sellPrice(info) * quantity
  return { ok: true, inventory: { ...removed.inventory, gold: removed.inventory.gold + gold }, gold }
}
