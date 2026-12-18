import { storageRules } from '../data/storage'
import { canCarry } from './encumbrance'
import { addItem, addToPack, countInPack, isValidQuantity, removeFromPack, takeFromPack, totalWeight, type InventoryState, type PackEntry, type RemovalRejection } from './inventory'
import { freezeDeep } from './events'
import { instanceInfo, legalEnhancement, type EnhancementRules } from './enhancement'
import { isStackable, itemInfo, type ItemInfo, type Items } from './items'

/** 倉庫：不計入負重；清單的形狀和背包相同（裝備每件一筆、其他疊放）。 */
export type Storage = readonly PackEntry[]

export interface StorageEntrySnapshot {
  readonly item: ItemInfo
  readonly quantity: number
}

/** storage-full：存入後格數會超過上限；insufficient-gold：付不起領取手續費。 */
export type StorageRejection = RemovalRejection | 'overweight' | 'storage-full' | 'insufficient-gold'

export type StorageChange =
  | { readonly ok: true; readonly inventory: InventoryState; readonly storage: Storage }
  | { readonly ok: false; readonly reason: StorageRejection }

/** 倉庫用掉的格數：堆疊型道具每種一格，裝備（不能堆疊）每個實例一格；清單的形狀已經是這個算法。 */
export function slotsUsed(storage: Storage): number {
  return storage.length
}

/** 存檔裡的倉庫清單（同一種堆疊型道具可能分成幾筆、裝備一筆可帶數量）依相同規則算出的格數；資料表沒有的道具各算一筆。 */
export function savedSlotsUsed(entries: readonly { readonly itemId: string; readonly enhancement: number; readonly quantity: number }[], items: Items): number {
  const stacks = new Set<string>()
  let slots = 0
  for (const { itemId, quantity } of entries) {
    const def = Object.hasOwn(items, itemId) ? items[itemId] : undefined
    if (def && (def.timed || !isStackable(def.kind))) slots += quantity
    else if (!stacks.has(itemId)) {
      stacks.add(itemId)
      slots += 1
    }
  }
  return slots
}

export function deposit(inventory: InventoryState, storage: Storage, items: Items, itemId: string, quantity: number, enhancement = 0): StorageChange {
  const removed = removeFromPack(inventory, items, itemId, quantity, enhancement)
  if (!removed.ok) return removed
  if (!Number.isSafeInteger(countInPack(storage, itemId, enhancement) + quantity)) return { ok: false, reason: 'invalid-quantity' }
  const stored = addToPack(storage, items, itemId, quantity, enhancement)
  if (slotsUsed(stored) > storageRules.slotLimit) return { ok: false, reason: 'storage-full' }
  return { ok: true, inventory: removed.inventory, storage: stored }
}

/** 取回背包：金幣要付得起手續費、取出後不能超過負重上限（capacity）；任一失敗都不扣費、不搬道具。 */
export function withdraw(inventory: InventoryState, storage: Storage, items: Items, itemId: string, quantity: number, capacity: number, enhancement = 0): StorageChange {
  const info = itemInfo(items, itemId)
  if (!info || countInPack(storage, itemId, enhancement) === 0) return { ok: false, reason: 'item-not-found' }
  const rest = isValidQuantity(quantity) ? takeFromPack(storage, itemId, quantity, enhancement) : null
  if (!rest) return { ok: false, reason: 'invalid-quantity' }
  if (inventory.gold < storageRules.withdrawFee) return { ok: false, reason: 'insufficient-gold' }
  if (!canCarry(totalWeight(inventory, items), info.weight * quantity, capacity)) return { ok: false, reason: 'overweight' }
  const carried = addItem(inventory, items, itemId, quantity, enhancement)
  return { ok: true, inventory: { ...carried, gold: carried.gold - storageRules.withdrawFee }, storage: rest }
}

export function storageSnapshot(storage: Storage, rules: EnhancementRules): readonly StorageEntrySnapshot[] {
  return Object.freeze(storage.flatMap(({ itemId, enhancement, quantity }) => {
    const item = instanceInfo(rules, { itemId, enhancement })
    return item ? [freezeDeep({ item, quantity })] : []
  }))
}

/** 從存檔還原倉庫；資料表裡沒有的道具直接丟掉，強化階夾回合法值（與還原背包一致）。 */
export function restoreStorage(saved: Storage, rules: EnhancementRules): Storage {
  return saved.filter(entry => itemInfo(rules.items, entry.itemId)).reduce((storage, entry) => addToPack(storage, rules.items, entry.itemId, entry.quantity, legalEnhancement(rules, entry)), [] as Storage)
}
