import { canCarry } from './encumbrance'
import { addItem, addToPack, countInPack, isValidQuantity, removeFromPack, takeFromPack, totalWeight, type InventoryState, type PackEntry, type RemovalRejection } from './inventory'
import { freezeDeep } from './events'
import { itemInfo, type ItemInfo, type Items } from './items'

/** 倉庫：不計入負重；清單的形狀和背包相同（裝備每件一筆、其他疊放）。 */
export type Storage = readonly PackEntry[]

export interface StorageEntrySnapshot {
  readonly item: ItemInfo
  readonly quantity: number
}

export type StorageRejection = RemovalRejection | 'overweight'

export type StorageChange =
  | { readonly ok: true; readonly inventory: InventoryState; readonly storage: Storage }
  | { readonly ok: false; readonly reason: StorageRejection }

export function deposit(inventory: InventoryState, storage: Storage, items: Items, itemId: string, quantity: number): StorageChange {
  const removed = removeFromPack(inventory, items, itemId, quantity)
  if (!removed.ok) return removed
  return { ok: true, inventory: removed.inventory, storage: addToPack(storage, items, itemId, quantity) }
}

/** 取回背包；取出後超過負重上限就拒絕（capacity 是負重上限）。 */
export function withdraw(inventory: InventoryState, storage: Storage, items: Items, itemId: string, quantity: number, capacity: number): StorageChange {
  const info = itemInfo(items, itemId)
  if (!info || countInPack(storage, itemId) === 0) return { ok: false, reason: 'item-not-found' }
  const rest = isValidQuantity(quantity) ? takeFromPack(storage, itemId, quantity) : null
  if (!rest) return { ok: false, reason: 'invalid-quantity' }
  if (!canCarry(totalWeight(inventory, items), info.weight * quantity, capacity)) return { ok: false, reason: 'overweight' }
  return { ok: true, inventory: addItem(inventory, items, itemId, quantity), storage: rest }
}

export function storageSnapshot(storage: Storage, items: Items): readonly StorageEntrySnapshot[] {
  return Object.freeze(storage.flatMap(({ itemId, quantity }) => {
    const item = itemInfo(items, itemId)
    return item ? [freezeDeep({ item, quantity })] : []
  }))
}

/** 從存檔還原倉庫；資料表裡沒有的道具直接丟掉（與還原背包一致）。 */
export function restoreStorage(saved: Storage, items: Items): Storage {
  return saved.filter(entry => itemInfo(items, entry.itemId)).reduce((storage, { itemId, quantity }) => addToPack(storage, items, itemId, quantity), [] as Storage)
}
