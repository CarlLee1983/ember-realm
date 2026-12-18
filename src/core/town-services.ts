import { isSmith, reservedFor } from '../data/smith'
import { craftItem, type CraftRejection } from './smith'
import type { GameEvent, TransactionAction } from './events'
import { countInPack, type InventoryState } from './inventory'
import { itemInfo, itemRef, type ItemInfo, type Items } from './items'
import type { GameMap, Point } from './map'
import { withinReach } from './movement'
import { npcInReach } from './npcs'
import { buyItem, sellItem, sellBatch, type BatchRejection, type SaleLine, type PurchaseRejection } from './shop'
import { storageRules } from '../data/storage'
import { deposit, withdraw, type Storage, type StorageRejection } from './storage'

export type TownCommand =
  | { readonly type: 'craft'; readonly npcId: string; readonly recipeId: string }
  | { readonly type: 'sell-batch'; readonly npcId: string; readonly lines: readonly SaleLine[] }
  | { readonly type: 'buy'; readonly itemId: string; readonly quantity?: number }
  | { readonly type: 'sell'; readonly itemId: string; readonly quantity?: number; readonly enhancement?: number }
  | { readonly type: 'deposit'; readonly itemId: string; readonly quantity?: number; readonly enhancement?: number }
  | { readonly type: 'withdraw'; readonly itemId: string; readonly quantity?: number; readonly enhancement?: number }

export type TownRejection = 'out-of-reach' | 'material-reserved' | BatchRejection | CraftRejection | PurchaseRejection | StorageRejection

export interface TownState {
  readonly inventory: InventoryState
  readonly storage: Storage
}

export interface TownContext {
  readonly map: GameMap
  readonly items: Items
  readonly position: Point
  readonly trackedRecipeId?: string
  /** 玩家目前的負重上限。 */
  readonly capacity: number
  /** 玩家到過的最高等級；商人的部分商品依它計價。 */
  readonly highestLevel: number
  /** 聲望級給商人買賣價的倍率（倉庫管理員與祭司不受影響）。 */
  readonly prices: { readonly buy: number; readonly sell: number }
}

export type TownChange =
  | { readonly ok: true; readonly state: TownState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly reason: TownRejection }

function transaction(action: TransactionAction, item: ItemInfo, enhancement: number, quantity: number, gold: number): readonly GameEvent[] {
  return [{ type: 'transaction', action, ...itemRef({ ...item, enhancement }), quantity, gold }, { type: 'save-due' }]
}

/** 賣單通過舊價與數量核對後，檢查這次賣出的材料是否仍留足追蹤份數。 */
function invadesReserve(inventory: InventoryState, recipeId: string | undefined, itemId: string): boolean {
  const keep = reservedFor(recipeId, itemId)
  return keep > 0 && countInPack(inventory.pack, itemId) < keep
}

/** 製作、買、賣、存、取：要站在對應 NPC（商人／倉庫管理員）旁邊。成功時一併回報交易事件與存檔時機。 */
export function runTownCommand(command: TownCommand, { inventory, storage }: TownState, { map, items, position, capacity, highestLevel, prices, trackedRecipeId }: TownContext): TownChange {
  if (command.type === 'craft' || command.type === 'sell-batch') {
    if (!map.npcs.some(npc => npc.role === 'merchant' && npc.id === command.npcId && withinReach(map, position, npc.at))) return { ok: false, reason: 'out-of-reach' }
    if (command.type === 'craft') {
      if (!isSmith(command.npcId)) return { ok: false, reason: 'out-of-reach' }
      const made = craftItem(inventory, items, command.recipeId, capacity)
      if (!made.ok) return made
      return { ok: true, state: { inventory: made.inventory, storage }, events: transaction('craft', made.item, 0, 1, made.fee) }
    }
    const sold = sellBatch(inventory, items, command.lines, prices.sell)
    if (!sold.ok) return sold
    if (command.lines.some(({ itemId }) => invadesReserve(sold.inventory, trackedRecipeId, itemId))) return { ok: false, reason: 'material-reserved' }
    const events = command.lines.map(({ itemId, quantity, enhancement, unitPrice }): GameEvent => ({
      type: 'transaction', action: 'sell', ...itemRef({ ...requireInfo(itemInfo(items, itemId)), enhancement }), quantity, gold: quantity * unitPrice,
    }))
    return { ok: true, state: { inventory: sold.inventory, storage }, events: [...events, { type: 'save-due' }] }
  }
  const quantity = command.quantity ?? 1
  const info = itemInfo(items, command.itemId)
  switch (command.type) {
    case 'buy': {
      const merchant = npcInReach(map, position, 'merchant')
      if (!merchant) return { ok: false, reason: 'out-of-reach' }
      const bought = buyItem(inventory, items, merchant.stock, command.itemId, quantity, capacity, highestLevel, prices.buy)
      if (!bought.ok) return bought
      return { ok: true, state: { inventory: bought.inventory, storage }, events: transaction('buy', requireInfo(info), 0, quantity, bought.gold) }
    }
    case 'sell': {
      if (!npcInReach(map, position, 'merchant')) return { ok: false, reason: 'out-of-reach' }
      const enhancement = command.enhancement ?? 0
      const sold = sellItem(inventory, items, command.itemId, quantity, enhancement, prices.sell)
      if (!sold.ok) return sold
      if (invadesReserve(sold.inventory, trackedRecipeId, command.itemId)) return { ok: false, reason: 'material-reserved' }
      return { ok: true, state: { inventory: sold.inventory, storage }, events: transaction('sell', requireInfo(info), enhancement, quantity, sold.gold) }
    }
    case 'deposit':
    case 'withdraw': {
      if (!npcInReach(map, position, 'storekeeper')) return { ok: false, reason: 'out-of-reach' }
      const enhancement = command.enhancement ?? 0
      const moved = command.type === 'deposit' ? deposit(inventory, storage, items, command.itemId, quantity, enhancement) : withdraw(inventory, storage, items, command.itemId, quantity, capacity, enhancement)
      if (!moved.ok) return moved
      return { ok: true, state: { inventory: moved.inventory, storage: moved.storage }, events: transaction(command.type, requireInfo(info), enhancement, quantity, command.type === 'withdraw' ? storageRules.withdrawFee : 0) }
    }
  }
}

/** 買賣與存取成功就代表道具在資料表裡；型別上的 null 只是還沒收窄。 */
function requireInfo(info: ItemInfo | null): ItemInfo {
  if (!info) throw new Error('成交的道具不在資料表裡')
  return info
}
