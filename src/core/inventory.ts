import { deriveStats, type DerivedStats, type CharacterState } from './character'
import { loadBand, type LoadBand } from './encumbrance'
import { freezeDeep, type GameEvent } from './events'
import { equipmentSlots, isStackable, itemInfo, slotOf, sumBonuses, type EquipmentSlot, type ItemInfo, type Items } from './items'
import type { Loot } from './loot'

export interface PackEntry {
  readonly itemId: string
  readonly quantity: number
}

/** 玩家身上的東西：金幣、背包、穿在身上的裝備。穿在身上的裝備不在背包清單裡，但計入負重。 */
export interface InventoryState {
  readonly gold: number
  readonly pack: readonly PackEntry[]
  readonly equipment: Readonly<Record<EquipmentSlot, string | null>>
}

export const emptyInventory: InventoryState = { gold: 0, pack: [], equipment: { weapon: null, armor: null } }

export type InventoryRejection = 'item-not-found' | 'not-equippable' | 'nothing-equipped' | 'invalid-quantity'

export type InventoryChange =
  | { readonly ok: true; readonly inventory: InventoryState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly reason: InventoryRejection }

function stackable(items: Items, itemId: string): boolean {
  const def = items[itemId]
  return def ? isStackable(def.kind) : false
}

/** 放進清單：消耗品與雜物疊在同一格，裝備每件各佔一格。背包與倉庫共用。 */
export function addToPack(pack: readonly PackEntry[], items: Items, itemId: string, quantity: number): readonly PackEntry[] {
  if (stackable(items, itemId)) {
    return pack.some(entry => entry.itemId === itemId)
      ? pack.map(entry => (entry.itemId === itemId ? { ...entry, quantity: entry.quantity + quantity } : entry))
      : [...pack, { itemId, quantity }]
  }
  return [...pack, ...Array.from({ length: quantity }, () => ({ itemId, quantity: 1 }))]
}

/** 清單裡這種道具的總數量。 */
export function countInPack(pack: readonly PackEntry[], itemId: string): number {
  return pack.filter(entry => entry.itemId === itemId).reduce((total, entry) => total + entry.quantity, 0)
}

/** 從清單拿走 quantity 個；數量不夠回傳 null。 */
export function takeFromPack(pack: readonly PackEntry[], itemId: string, quantity: number): readonly PackEntry[] | null {
  if (countInPack(pack, itemId) < quantity) return null
  let remaining = quantity
  return pack.flatMap(entry => {
    if (entry.itemId !== itemId || remaining === 0) return [entry]
    const taken = Math.min(remaining, entry.quantity)
    remaining -= taken
    return entry.quantity > taken ? [{ ...entry, quantity: entry.quantity - taken }] : []
  })
}

export function addItem(inventory: InventoryState, items: Items, itemId: string, quantity: number): InventoryState {
  return { ...inventory, pack: addToPack(inventory.pack, items, itemId, quantity) }
}

/** 從背包拿走 quantity 個；數量不夠回傳 null。 */
export function removeItem(inventory: InventoryState, itemId: string, quantity: number): InventoryState | null {
  const pack = takeFromPack(inventory.pack, itemId, quantity)
  return pack && { ...inventory, pack }
}

/** 地上這件東西放進背包後增加的重量；金幣是 0。 */
export function lootWeight(items: Items, loot: Loot): number {
  return loot.kind === 'gold' ? 0 : (itemInfo(items, loot.itemId)?.weight ?? 0) * loot.quantity
}

export function addLoot(inventory: InventoryState, items: Items, loot: Loot): InventoryState {
  return loot.kind === 'gold' ? { ...inventory, gold: inventory.gold + loot.amount } : addItem(inventory, items, loot.itemId, loot.quantity)
}

function infoOf(items: Items, itemId: string): ItemInfo {
  const info = itemInfo(items, itemId)
  if (!info) throw new Error(`未知的道具：${itemId}`)
  return info
}

/** 穿上背包裡的一件裝備；該欄位原有的裝備回到背包。 */
export function equipItem(inventory: InventoryState, items: Items, itemId: string): InventoryChange {
  const info = itemInfo(items, itemId)
  const removed = info && removeItem(inventory, itemId, 1)
  if (!info || !removed) return { ok: false, reason: 'item-not-found' }
  const slot = slotOf(info.kind)
  if (!slot) return { ok: false, reason: 'not-equippable' }
  const previous = inventory.equipment[slot]
  const worn = { ...removed, equipment: { ...removed.equipment, [slot]: itemId } }
  return { ok: true, inventory: previous ? addItem(worn, items, previous, 1) : worn, events: [{ type: 'equipped', slot, itemId, name: info.name, rarity: info.rarity }] }
}

export function unequipItem(inventory: InventoryState, items: Items, slot: EquipmentSlot): InventoryChange {
  const worn = inventory.equipment[slot]
  if (!worn) return { ok: false, reason: 'nothing-equipped' }
  const bare = { ...inventory, equipment: { ...inventory.equipment, [slot]: null } }
  const { name, rarity } = infoOf(items, worn)
  return { ok: true, inventory: addItem(bare, items, worn, 1), events: [{ type: 'unequipped', slot, itemId: worn, name, rarity }] }
}

export type RemovalRejection = 'item-not-found' | 'item-equipped' | 'invalid-quantity'

export type Removal =
  | { readonly ok: true; readonly inventory: InventoryState }
  | { readonly ok: false; readonly reason: RemovalRejection }

/** 數量要是正整數。 */
export function isValidQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1
}

/** 從背包拿走 quantity 個（賣出、存倉庫）；只穿在身上、背包裡沒有的裝備要先卸下。 */
export function removeFromPack(inventory: InventoryState, items: Items, itemId: string, quantity: number): Removal {
  if (!itemInfo(items, itemId)) return { ok: false, reason: 'item-not-found' }
  if (countInPack(inventory.pack, itemId) === 0) {
    return { ok: false, reason: equipmentSlots.some(slot => inventory.equipment[slot] === itemId) ? 'item-equipped' : 'item-not-found' }
  }
  const removed = isValidQuantity(quantity) ? removeItem(inventory, itemId, quantity) : null
  return removed ? { ok: true, inventory: removed } : { ok: false, reason: 'invalid-quantity' }
}

export type DropResult =
  | { readonly ok: true; readonly inventory: InventoryState; readonly loot: Loot }
  | { readonly ok: false; readonly reason: InventoryRejection }

/** 從背包丟出 quantity 個；實際放到地上由呼叫端處理。 */
export function dropItem(inventory: InventoryState, items: Items, itemId: string, quantity: number): DropResult {
  const info = itemInfo(items, itemId)
  if (!info || countInPack(inventory.pack, itemId) === 0) return { ok: false, reason: 'item-not-found' }
  const removed = isValidQuantity(quantity) ? removeItem(inventory, itemId, quantity) : null
  if (!removed) return { ok: false, reason: 'invalid-quantity' }
  return { ok: true, inventory: removed, loot: { kind: 'item', itemId, name: info.name, rarity: info.rarity, quantity } }
}

function equippedInfos(inventory: InventoryState, items: Items): ItemInfo[] {
  return equipmentSlots.flatMap(slot => {
    const id = inventory.equipment[slot]
    const info = id ? itemInfo(items, id) : null
    return info ? [info] : []
  })
}

/** 身上裝備提供的衍生數值加成。 */
export function equipmentBonuses(inventory: InventoryState, items: Items) {
  return sumBonuses(equippedInfos(inventory, items))
}

/** 背包加身上裝備的總重量（金幣沒有重量）。 */
export function totalWeight(inventory: InventoryState, items: Items): number {
  const packed = inventory.pack.reduce((total, { itemId, quantity }) => total + (itemInfo(items, itemId)?.weight ?? 0) * quantity, 0)
  return packed + equippedInfos(inventory, items).reduce((total, info) => total + info.weight, 0)
}

export interface PackEntrySnapshot {
  readonly item: ItemInfo
  readonly quantity: number
  /** 穿上這件裝備後的衍生數值（取代同欄位原有的裝備）；不能穿的道具為 null。 */
  readonly statsIfEquipped: DerivedStats | null
}

export interface InventorySnapshot {
  readonly gold: number
  readonly pack: readonly PackEntrySnapshot[]
  readonly equipment: Readonly<Record<EquipmentSlot, ItemInfo | null>>
  /** 背包加身上裝備的總重量。 */
  readonly weight: number
  /** 負重上限；建角前為 0。 */
  readonly capacity: number
  readonly load: LoadBand
}

/** 這份背包與裝備對應的衍生數值加成（裝備之外還可能含增益）。 */
export type BonusesFor = (inventory: InventoryState) => Partial<DerivedStats>

function statsIfEquipped(inventory: InventoryState, bonusesFor: BonusesFor, character: CharacterState | null, info: ItemInfo): DerivedStats | null {
  const slot = slotOf(info.kind)
  if (!slot || !character) return null
  const swapped = { ...inventory, equipment: { ...inventory.equipment, [slot]: info.id } }
  return Object.freeze(deriveStats(character.attributes, character.level, bonusesFor(swapped)))
}

export function inventorySnapshot(inventory: InventoryState, items: Items, character: CharacterState | null, bonusesFor: BonusesFor): InventorySnapshot {
  const entries = inventory.pack.flatMap(({ itemId, quantity }) => {
    const item = itemInfo(items, itemId)
    return item ? [Object.freeze({ item: freezeDeep(item), quantity, statsIfEquipped: statsIfEquipped(inventory, bonusesFor, character, item) })] : []
  })
  const worn = (slot: EquipmentSlot) => {
    const id = inventory.equipment[slot]
    const info = id ? itemInfo(items, id) : null
    return info && freezeDeep(info)
  }
  const weight = totalWeight(inventory, items)
  const capacity = character ? deriveStats(character.attributes, character.level, bonusesFor(inventory)).carryCapacity : 0
  return Object.freeze({
    gold: inventory.gold,
    pack: Object.freeze(entries),
    equipment: Object.freeze({ weapon: worn('weapon'), armor: worn('armor') }),
    weight,
    capacity,
    load: loadBand(weight, capacity),
  })
}

/**
 * 從存檔還原。資料表裡沒有的道具（存檔來自別的版本）直接丟掉，不讓遊戲開不起來；
 * 裝備欄位放了不屬於它的道具，改放回背包。
 */
export function restoreInventory(saved: InventoryState, items: Items): InventoryState {
  const known = (itemId: string) => itemInfo(items, itemId) !== null
  const packed = saved.pack.filter(entry => known(entry.itemId)).reduce((state, { itemId, quantity }) => addItem(state, items, itemId, quantity), emptyInventory)
  return equipmentSlots.reduce((state, slot) => {
    const itemId = saved.equipment[slot]
    if (!itemId || !known(itemId)) return state
    const info = infoOf(items, itemId)
    if (slotOf(info.kind) !== slot) return addItem(state, items, itemId, 1)
    return { ...state, equipment: { ...state.equipment, [slot]: itemId } }
  }, { ...packed, gold: saved.gold })
}
