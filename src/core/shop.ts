import { priceAt } from '../data/prices'
import { shopRules } from '../data/shop'
import { canCarry } from './encumbrance'
import { scaled } from './reputation'
import { addGold, addItem, isValidQuantity, removeFromPack, totalWeight, type InventoryState, type RemovalRejection } from './inventory'
import { itemInfo, type ItemInfo, type Items } from './items'
import type { StockEntry } from './map'

export type PurchaseRejection = 'not-for-sale' | 'invalid-quantity' | 'insufficient-gold' | 'overweight'

export type Purchase =
  | { readonly ok: true; readonly inventory: InventoryState; readonly gold: number }
  | { readonly ok: false; readonly reason: PurchaseRejection }

export type Sale =
  | { readonly ok: true; readonly inventory: InventoryState; readonly gold: number }
  | { readonly ok: false; readonly reason: RemovalRejection }

/** 賣給商人的單價：基準價乘賣出比例，再乘聲望級的賣出倍率，向下取整；畫面顯示賣價與核心結算共用（倍率取自快照）。 */
export function sellPrice(item: Pick<ItemInfo, 'price'>, factor = 1): number {
  return Math.floor(scaled(item.price * shopRules.sellPriceRatio, factor))
}

/** 價目價乘聲望級的購買倍率，四捨五入、至少 1；商人與招募官共用。 */
export function adjustedPrice(listed: number, factor = 1): number {
  return Math.max(1, Math.round(scaled(listed, factor)))
}

/** 商人這一項商品現在的單價：價目價（固定值，或依最高等級查表）乘聲望級的購買倍率，四捨五入、至少 1；畫面顯示價格與核心結算共用。 */
export function stockPrice({ price }: StockEntry, highestLevel: number, factor = 1): number {
  return adjustedPrice(typeof price === 'number' ? price : priceAt(price, highestLevel), factor)
}

/** 在商人的價目裡買 quantity 個，依角色目前的最高等級計價；capacity 是負重上限，買下後超過就拒絕。 */
export function buyItem(inventory: InventoryState, items: Items, stock: readonly StockEntry[], itemId: string, quantity: number, capacity: number, highestLevel: number, factor = 1): Purchase {
  const listing = stock.find(entry => entry.itemId === itemId)
  const info = itemInfo(items, itemId)
  if (!listing || !info) return { ok: false, reason: 'not-for-sale' }
  if (!isValidQuantity(quantity)) return { ok: false, reason: 'invalid-quantity' }
  const cost = stockPrice(listing, highestLevel, factor) * quantity
  if (cost > inventory.gold) return { ok: false, reason: 'insufficient-gold' }
  if (!canCarry(totalWeight(inventory, items), info.weight * quantity, capacity)) return { ok: false, reason: 'overweight' }
  return { ok: true, inventory: { ...addItem(inventory, items, itemId, quantity), gold: inventory.gold - cost }, gold: cost }
}

/** 賣出價只看道具基準價，不看強化階。 */
export function sellItem(inventory: InventoryState, items: Items, itemId: string, quantity: number, enhancement = 0, factor = 1): Sale {
  const removed = removeFromPack(inventory, items, itemId, quantity, enhancement)
  const info = itemInfo(items, itemId)
  if (!removed.ok || !info) return removed.ok ? { ok: false, reason: 'item-not-found' } : removed
  const gold = sellPrice(info, factor) * quantity
  return { ok: true, inventory: { ...removed.inventory, gold: addGold(removed.inventory.gold, gold) }, gold }
}
