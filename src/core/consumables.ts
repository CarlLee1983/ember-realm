import type { ItemUse } from '../data/items'
import type { DerivedStats, CharacterState } from './character'
import { countInPack, removeItem, type InventoryState } from './inventory'
import { itemInfo, type ItemInfo, type Items } from './items'

export type { ItemUse }

export type ConsumeRejection = 'item-not-found' | 'not-usable'

export type Consumption =
  | { readonly ok: true; readonly inventory: InventoryState; readonly item: ItemInfo; readonly use: ItemUse }
  | { readonly ok: false; readonly reason: ConsumeRejection }

/** 從背包用掉一個消耗品；沒有這件、或它沒有效果就被拒。效果由呼叫端套用。 */
export function consumeItem(inventory: InventoryState, items: Items, itemId: string): Consumption {
  const item = itemInfo(items, itemId)
  const removed = item && countInPack(inventory.pack, itemId) > 0 ? removeItem(inventory, itemId, 1) : null
  if (!item || !removed) return { ok: false, reason: 'item-not-found' }
  const use = items[itemId]?.use
  return use ? { ok: true, inventory: removed, item, use } : { ok: false, reason: 'not-usable' }
}

export interface Restoration {
  readonly state: CharacterState
  /** 實際回復的量（補到上限為止）。 */
  readonly hp: number
  readonly mp: number
}

/** 回復 HP／MP，不超過上限。 */
export function restore(state: CharacterState, use: Extract<ItemUse, { kind: 'restore' }>, stats: DerivedStats): Restoration {
  const hp = Math.min(stats.hpMax, state.hp + (use.hp ?? 0))
  const mp = Math.min(stats.mpMax, state.mp + (use.mp ?? 0))
  return { state: { ...state, hp, mp }, hp: hp - state.hp, mp: mp - state.mp }
}
