import type { GameEvent, TransactionAction } from './events'
import type { InventoryState } from './inventory'
import { itemInfo, itemRef, type ItemInfo, type Items } from './items'
import type { GameMap, Point } from './map'
import { npcInReach } from './npcs'
import { buyItem, sellItem, type PurchaseRejection } from './shop'
import { storageRules } from '../data/storage'
import { deposit, withdraw, type Storage, type StorageRejection } from './storage'

export type TownCommand =
  | { readonly type: 'buy'; readonly itemId: string; readonly quantity?: number }
  | { readonly type: 'sell'; readonly itemId: string; readonly quantity?: number; readonly enhancement?: number }
  | { readonly type: 'deposit'; readonly itemId: string; readonly quantity?: number; readonly enhancement?: number }
  | { readonly type: 'withdraw'; readonly itemId: string; readonly quantity?: number; readonly enhancement?: number }

export type TownRejection = 'out-of-reach' | PurchaseRejection | StorageRejection

export interface TownState {
  readonly inventory: InventoryState
  readonly storage: Storage
}

export interface TownContext {
  readonly map: GameMap
  readonly items: Items
  readonly position: Point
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

/** 買、賣、存、取：要站在對應 NPC（商人／倉庫管理員）旁邊。成功時一併回報交易事件與存檔時機。 */
export function runTownCommand(command: TownCommand, { inventory, storage }: TownState, { map, items, position, capacity, highestLevel, prices }: TownContext): TownChange {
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
