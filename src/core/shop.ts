import { priceAt } from '../data/prices'
import { shopRules } from '../data/shop'
import { scaled } from './reputation'
import { addGold, addItem, isValidQuantity, removeFromPack, roundWeight, totalWeight, type InventorySnapshot, type PackEntrySnapshot, type InventoryState, type RemovalRejection } from './inventory'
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

/** 背包重量精度為兩位小數，先換算為整數，避免剛好滿載時少算一支箭。 */
export function purchaseLimit({ gold, capacity, weight }: Pick<InventorySnapshot, 'gold' | 'capacity' | 'weight'>, unitPrice: number, unitWeight: number): number {
  const space = Math.round(capacity * 100) - Math.round(weight * 100)
  if (space < 0 || unitPrice <= 0) return 0
  const affordable = Math.floor(gold / unitPrice)
  return unitWeight === 0 ? affordable : Math.min(affordable, Math.floor(space / Math.round(unitWeight * 100)))
}

/** 在商人的價目裡買 quantity 個，依角色目前的最高等級計價；capacity 是負重上限，買下後超過就拒絕。 */
export function buyItem(inventory: InventoryState, items: Items, stock: readonly StockEntry[], itemId: string, quantity: number, capacity: number, highestLevel: number, factor = 1): Purchase {
  const listing = stock.find(entry => entry.itemId === itemId)
  const info = itemInfo(items, itemId)
  if (!listing || !info) return { ok: false, reason: 'not-for-sale' }
  if (!isValidQuantity(quantity)) return { ok: false, reason: 'invalid-quantity' }
  const price = stockPrice(listing, highestLevel, factor)
  const cost = price * quantity
  if (cost > inventory.gold) return { ok: false, reason: 'insufficient-gold' }
  if (quantity > purchaseLimit({ gold: inventory.gold, capacity, weight: totalWeight(inventory, items) }, price, info.weight)) return { ok: false, reason: 'overweight' }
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

export interface SaleLine {
  readonly itemId: string
  readonly enhancement: number
  readonly quantity: number
  readonly unitPrice: number
}

export type BatchRejection = RemovalRejection | 'not-sellable' | 'price-changed' | 'gold-cap'

function checkLines(lines: readonly SaleLine[]): BatchRejection | null {
  if (!Array.isArray(lines) || !lines.length) return 'invalid-quantity'
  const seen = new Set<string>()
  for (const line of lines) {
    if (!line || typeof line.itemId !== 'string' || !Number.isSafeInteger(line.enhancement) || line.enhancement < 0 || !Number.isSafeInteger(line.quantity) || line.quantity < 1) return 'invalid-quantity'
    const key = line.itemId + ':' + line.enhancement
    if (seen.has(key)) return 'invalid-quantity'
    seen.add(key)
  }
  return null
}

function checkPrice(item: ItemInfo, timed: boolean, line: SaleLine, factor: number): BatchRejection | null {
  if (item.bound || item.quest) return 'item-bound'
  const price = sellPrice(item, factor)
  if (timed || !Number.isSafeInteger(price) || price <= 0) return 'not-sellable'
  return line.unitPrice === price ? null : 'price-changed'
}

export function sellBatch(inventory: InventoryState, items: Items, lines: readonly SaleLine[], factor = 1):
  | { readonly ok: true; readonly inventory: InventoryState }
  | { readonly ok: false; readonly reason: BatchRejection } {
  const invalid = checkLines(lines)
  if (invalid) return { ok: false, reason: invalid }
  for (const line of lines) {
    const removed = removeFromPack(inventory, items, line.itemId, line.quantity, line.enhancement)
    if (!removed.ok) return removed
    const info = itemInfo(items, line.itemId)
    if (!info) return { ok: false, reason: 'item-not-found' }
    const reason = checkPrice(info, !!items[line.itemId]?.timed, line, factor)
    if (reason) return { ok: false, reason }
    const gold = inventory.gold + line.quantity * line.unitPrice
    if (gold > shopRules.goldCap) return { ok: false, reason: 'gold-cap' }
    inventory = { ...removed.inventory, gold }
  }
  return { ok: true, inventory }
}

/** 快照只用來預覽。gold 是收入，weight 是賣完後的總負重。 */
export function previewSale(inventory: Pick<InventorySnapshot, 'pack' | 'gold' | 'weight'>, lines: readonly SaleLine[], factor = 1):
  | { readonly ok: true; readonly gold: number; readonly weight: number }
  | { readonly ok: false; readonly reason: BatchRejection } {
  const invalid = checkLines(lines)
  if (invalid) return { ok: false, reason: invalid }
  let gold = 0
  let weight = inventory.weight
  for (const line of lines) {
    const entries = inventory.pack.filter(({ item }) => item.id === line.itemId && item.enhancement === line.enhancement)
    if (!entries.length) return { ok: false, reason: 'item-not-found' }
    const item = entries[0].item
    const reason = checkPrice(item, entries.some(entry => entry.remainingMs !== null), line, factor)
    if (reason) return { ok: false, reason }
    if (entries.reduce((sum, entry) => sum + entry.quantity, 0) < line.quantity) return { ok: false, reason: 'invalid-quantity' }
    gold += line.unitPrice * line.quantity
    if (inventory.gold + gold > shopRules.goldCap) return { ok: false, reason: 'gold-cap' }
    weight -= item.weight * line.quantity
  }
  return { ok: true, gold, weight: roundWeight(weight) }
}

export function isSaleJunk({ item, remainingMs }: PackEntrySnapshot, factor = 1): boolean {
  return item.kind === 'misc' && item.rarity === 'common' && item.enhancement === 0 && !item.bound && !item.quest && remainingMs === null && sellPrice(item, factor) > 0
}
