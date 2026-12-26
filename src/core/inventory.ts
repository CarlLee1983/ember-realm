import type { DerivedStats } from './character'
import { loadBand, type LoadBand } from './encumbrance'
import { freezeDeep } from './events'
import { shopRules } from '../data/shop'
import { ammoSlotId, weaponSlotId, type EquipmentSlots } from '../data/equipment'
import type { GearRules } from './equipment'
import { instanceInfo, legalEnhancement } from './enhancement'
import { isBound, isStackable, itemInfo, slotIdOf, type ItemInfo, type ItemInstance, type Items } from './items'
import type { LearnInfo } from './learning'
import { itemLoot, type Loot } from './loot'
import type { SaveData } from './save'

type SaveInventory = SaveData['inventory']

/** 清單的一筆：道具實例加數量；裝備每件一筆（數量 1），堆疊型道具的強化階恆為 0。 */
export interface PackEntry extends ItemInstance {
  readonly quantity: number
  /** 限時道具（`ItemDef.timed`）才有：這一件剩餘的遊戲毫秒；限時道具每件各一筆，不疊放。 */
  readonly remainingMs?: number
}

/** 欄位 id 對各格的道具實例（空格為 null）；每個欄位的格數就是它的容量（戒指 2）。 */
export type EquipmentCells = Readonly<Record<string, readonly (ItemInstance | null)[]>>

/** 彈藥欄裡的一疊箭：整疊穿卸，所以不拆格。 */
export interface AmmoStack {
  readonly itemId: string
  readonly quantity: number
}

/** 玩家身上的東西：金幣、背包、穿在身上的裝備與彈藥欄。穿在身上的東西不在背包清單裡，但計入負重。 */
export interface InventoryState {
  readonly gold: number
  readonly pack: readonly PackEntry[]
  readonly equipment: EquipmentCells
  readonly ammo: AmmoStack | null
}

const isAmmoSlot = (id: string) => id === ammoSlotId

/** 彈藥欄不在 equipment 裡：它是一疊而不是一件裝備，所以只列有格子的欄位。 */
function gearSlots(slots: EquipmentSlots): EquipmentSlots {
  return slots.filter(slot => !isAmmoSlot(slot.id))
}

export function emptyEquipment(slots: EquipmentSlots): Record<string, (ItemInstance | null)[]> {
  return Object.fromEntries(gearSlots(slots).map(({ id, capacity }) => [id, Array.from({ length: capacity }, () => null)]))
}

export function emptyInventory(slots: EquipmentSlots): InventoryState {
  return { gold: 0, pack: [], equipment: emptyEquipment(slots), ammo: null }
}

export type InventoryRejection = 'item-not-found' | 'not-equippable' | 'nothing-equipped' | 'invalid-quantity' | 'item-bound'

function stackable(items: Items, itemId: string): boolean {
  const def = items[itemId]
  return def ? isStackable(def.kind) : false
}

/** 放進清單：消耗品與雜物疊在同一格，裝備與限時道具每件各佔一格（裝備帶自己的強化階，同名不同階分開；限時道具帶剩餘時間，新放進來的是整段期限）。背包與倉庫共用。 */
export function addToPack(pack: readonly PackEntry[], items: Items, itemId: string, quantity: number, enhancement = 0): readonly PackEntry[] {
  const timed = items[itemId]?.timed
  if (timed) return addTimed(pack, itemId, quantity, timed.durationMs)
  if (stackable(items, itemId)) {
    return pack.some(entry => entry.itemId === itemId)
      ? pack.map(entry => (entry.itemId === itemId ? { ...entry, quantity: entry.quantity + quantity } : entry))
      : [...pack, { itemId, enhancement: 0, quantity }]
  }
  return [...pack, ...Array.from({ length: quantity }, () => ({ itemId, enhancement, quantity: 1 }))]
}

/** 限時道具一件一格，各帶自己的剩餘毫秒。 */
function addTimed(pack: readonly PackEntry[], itemId: string, quantity: number, remainingMs: number): readonly PackEntry[] {
  return [...pack, ...Array.from({ length: quantity }, () => ({ itemId, enhancement: 0, quantity: 1, remainingMs }))]
}

/** 清單裡這種實例（道具 id 加強化階，缺省 0）的總數量。 */
export function countInPack(pack: readonly PackEntry[], itemId: string, enhancement = 0): number {
  return pack.filter(entry => entry.itemId === itemId && entry.enhancement === enhancement).reduce((total, entry) => total + entry.quantity, 0)
}

/** 從清單拿走 quantity 個這種實例；數量不夠回傳 null。 */
export function takeFromPack(pack: readonly PackEntry[], itemId: string, quantity: number, enhancement = 0): readonly PackEntry[] | null {
  if (countInPack(pack, itemId, enhancement) < quantity) return null
  let remaining = quantity
  return pack.flatMap(entry => {
    if (entry.itemId !== itemId || entry.enhancement !== enhancement || remaining === 0) return [entry]
    const taken = Math.min(remaining, entry.quantity)
    remaining -= taken
    return entry.quantity > taken ? [{ ...entry, quantity: entry.quantity - taken }] : []
  })
}

/** 背包裡的某一筆：同道具同強化階的第 nth 筆（0 起算，依背包順序）。 */
export interface PackRef extends ItemInstance {
  readonly nth: number
}

function packIndex(pack: readonly PackEntry[], { itemId, enhancement, nth }: PackRef): number {
  let seen = 0
  return pack.findIndex(entry => entry.itemId === itemId && entry.enhancement === enhancement && seen++ === nth)
}

/** 把一筆移到 target 原本的位置，其餘依序遞補；target 為 null 就移到最後。指不到任一筆回傳 null。 */
export function moveInPack<T extends PackEntry>(pack: readonly T[], source: PackRef, target: PackRef | null): readonly T[] | null {
  const from = packIndex(pack, source)
  const to = target === null ? pack.length - 1 : packIndex(pack, target)
  const moved = pack[from]
  if (!moved || to < 0) return null
  const rest = pack.filter((_, index) => index !== from)
  return [...rest.slice(0, to), moved, ...rest.slice(to)]
}

export function addItem(inventory: InventoryState, items: Items, itemId: string, quantity: number, enhancement = 0): InventoryState {
  return { ...inventory, pack: addToPack(inventory.pack, items, itemId, quantity, enhancement) }
}

/** 從背包拿走 quantity 個這種實例；數量不夠回傳 null。 */
export function removeItem(inventory: InventoryState, itemId: string, quantity: number, enhancement = 0): InventoryState | null {
  const pack = takeFromPack(inventory.pack, itemId, quantity, enhancement)
  return pack && { ...inventory, pack }
}

/** 地上這件東西放進背包後增加的重量；金幣是 0。 */
export function lootWeight(items: Items, loot: Loot): number {
  return loot.kind === 'gold' ? 0 : (itemInfo(items, loot.itemId)?.weight ?? 0) * loot.quantity
}

/** 加金幣，加到上限為止，多的丟棄。 */
export function addGold(gold: number, amount: number): number {
  return Math.min(shopRules.goldCap, gold + amount)
}

export function addLoot(inventory: InventoryState, items: Items, loot: Loot): InventoryState {
  return loot.kind === 'gold' ? { ...inventory, gold: addGold(inventory.gold, loot.amount) } : addItem(inventory, items, loot.itemId, loot.quantity, loot.enhancement)
}

export type RemovalRejection = 'item-not-found' | 'item-equipped' | 'invalid-quantity' | 'item-bound'

export type Removal =
  | { readonly ok: true; readonly inventory: InventoryState }
  | { readonly ok: false; readonly reason: RemovalRejection }

/** 數量要是正整數。 */
export function isValidQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1
}

/** 穿在身上的每件裝備實例（不含彈藥欄）。 */
export function wornInstances(inventory: InventoryState): ItemInstance[] {
  const worn: ItemInstance[] = []
  for (const cells of Object.values(inventory.equipment)) for (const cell of cells) if (cell !== null) worn.push(cell)
  return worn
}

/** 從背包拿走 quantity 個這種實例（賣出、存倉庫）；只穿在身上、背包裡沒有的裝備要先卸下，綁定的道具不能賣也不能存。 */
export function removeFromPack(inventory: InventoryState, items: Items, itemId: string, quantity: number, enhancement = 0): Removal {
  if (!itemInfo(items, itemId)) return { ok: false, reason: 'item-not-found' }
  const def = items[itemId]
  if (def && isBound(def)) return { ok: false, reason: 'item-bound' }
  if (countInPack(inventory.pack, itemId, enhancement) === 0) {
    const worn = wornInstances(inventory).some(cell => cell.itemId === itemId && cell.enhancement === enhancement)
    return { ok: false, reason: worn || (enhancement === 0 && inventory.ammo?.itemId === itemId) ? 'item-equipped' : 'item-not-found' }
  }
  const removed = isValidQuantity(quantity) ? removeItem(inventory, itemId, quantity, enhancement) : null
  return removed ? { ok: true, inventory: removed } : { ok: false, reason: 'invalid-quantity' }
}

export type DropResult =
  | { readonly ok: true; readonly inventory: InventoryState; readonly loot: Loot }
  | { readonly ok: false; readonly reason: InventoryRejection }

/** 從背包丟出 quantity 個這種實例；實際放到地上由呼叫端處理。 */
export function dropItem(inventory: InventoryState, items: Items, itemId: string, quantity: number, enhancement = 0): DropResult {
  const info = itemInfo(items, itemId)
  if (!info || countInPack(inventory.pack, itemId, enhancement) === 0) return { ok: false, reason: 'item-not-found' }
  if (info.bound) return { ok: false, reason: 'item-bound' }
  const removed = isValidQuantity(quantity) ? removeItem(inventory, itemId, quantity, enhancement) : null
  if (!removed) return { ok: false, reason: 'invalid-quantity' }
  return { ok: true, inventory: removed, loot: itemLoot({ ...info, enhancement }, quantity) }
}

/** 身上穿的每件裝備的道具資料（不含彈藥欄）；重量不看強化階，所以給基礎資料就夠。 */
export function equippedInfos(inventory: InventoryState, items: Items): ItemInfo[] {
  return wornInstances(inventory).flatMap(({ itemId }) => {
    const info = itemInfo(items, itemId)
    return info ? [info] : []
  })
}

/** 浮點的重量相加會冒出尾數（箭矢每支 0.1），統一收在兩位小數。 */
export function roundWeight(weight: number): number {
  return Math.round(weight * 100) / 100
}

/** 背包、身上裝備與彈藥欄的總重量（金幣沒有重量）。 */
export function totalWeight(inventory: InventoryState, items: Items): number {
  const weightOf = (itemId: string) => items[itemId]?.weight ?? 0
  const packed = inventory.pack.reduce((total, { itemId, quantity }) => total + weightOf(itemId) * quantity, 0)
  const worn = wornInstances(inventory).reduce((total, { itemId }) => total + weightOf(itemId), 0)
  const arrows = inventory.ammo ? weightOf(inventory.ammo.itemId) * inventory.ammo.quantity : 0
  return roundWeight(packed + worn + arrows)
}

export interface PackEntrySnapshot {
  readonly item: ItemInfo
  readonly quantity: number
  /** 技能書才有：學會的技能與目前能不能學；其他道具為 null。 */
  readonly learn: LearnInfo | null
  /** 限時道具才有：剩餘的遊戲毫秒（畫面以分鐘顯示）；其他道具為 null。 */
  readonly remainingMs: number | null
  /** 穿上這件裝備後的衍生數值（取代它的欄位原有的裝備）；不是欄位裝備（含彈藥）的道具為 null。 */
  readonly statsIfEquipped: DerivedStats | null
  /** 同一欄有多格時，另列指定每一格替換後的數值。預設試穿仍取第一個空格或第一格。 */
  readonly statsIfEquippedByIndex?: readonly (DerivedStats | null)[]
}

export interface AmmoSnapshot {
  readonly item: ItemInfo
  readonly quantity: number
}

export interface InventorySnapshot {
  readonly gold: number
  readonly pack: readonly PackEntrySnapshot[]
  /** 欄位 id 對各格的裝備（空格為 null）；不含彈藥欄。 */
  readonly equipment: Readonly<Record<string, readonly (ItemInfo | null)[]>>
  /** 彈藥欄：箭種（item）與箭數；沒放為 null。 */
  readonly ammo: AmmoSnapshot | null
  /** 目前手上的武器類型 id；沒有武器（徒手）為 null。 */
  readonly weaponType: string | null
  /** 背包加身上裝備的總重量。 */
  readonly weight: number
  /** 負重上限；建角前為 0。 */
  readonly capacity: number
  readonly expeditionCarry?: true
  readonly load: LoadBand
}

/** 角色穿著這份背包與裝備時的衍生數值（含裝備與增益）。 */
export type StatsFor = (inventory: InventoryState) => DerivedStats

/** 這件裝備會穿進的格：同欄位有空格就用空格（戒指），沒有就取代第一格。 */
export function targetCell(inventory: InventoryState, slotId: string): number {
  const cells = inventory.equipment[slotId] ?? []
  return Math.max(0, cells.indexOf(null))
}

export function statsIfEquipped(inventory: InventoryState, statsFor: StatsFor | null, info: ItemInfo, index?: number): DerivedStats | null {
  const slotId = info.kind === 'ammo' ? null : slotIdOf(info)
  const cells = slotId === null ? undefined : inventory.equipment[slotId]
  if (slotId === null || !cells || !statsFor) return null
  const at = index ?? targetCell(inventory, slotId)
  if (!Number.isInteger(at) || at < 0 || at >= cells.length) return null
  const swapped = { ...inventory, equipment: { ...inventory.equipment, [slotId]: cells.map((cell, index) => (index === at ? { itemId: info.id, enhancement: info.enhancement } : cell)) } }
  return Object.freeze(statsFor(swapped))
}

/** 某欄位某格穿著的道具實例；空格或沒有這個欄位為 null。 */
export function wornIn(inventory: InventoryState, slotId: string, index = 0): ItemInstance | null {
  return inventory.equipment[slotId]?.[index] ?? null
}

/** statsFor、learnOf 為 null 表示還沒有角色：沒有穿上後的數值與學習狀態，負重上限為 0。 */
export function inventorySnapshot(inventory: InventoryState, rules: GearRules, statsFor: StatsFor | null, learnOf: ((itemId: string) => LearnInfo | null) | null, expeditionCarry?: true): InventorySnapshot {
  const { items } = rules
  const entries = inventory.pack.flatMap(({ itemId, enhancement, quantity, remainingMs }) => {
    const item = instanceInfo(rules, { itemId, enhancement })
    if (!item) return []
    const slot = slotIdOf(item)
    const cells = slot && inventory.equipment[slot]
    const byIndex = cells && cells.length > 1 && statsFor
      ? Object.freeze(cells.map((_, index) => statsIfEquipped(inventory, statsFor, item, index))) : undefined
    return [Object.freeze({
      item: freezeDeep(item), quantity, learn: learnOf && freezeDeep(learnOf(itemId)), remainingMs: remainingMs ?? null,
      statsIfEquipped: byIndex && slot ? byIndex[targetCell(inventory, slot)] : statsIfEquipped(inventory, statsFor, item),
      ...(byIndex && { statsIfEquippedByIndex: byIndex }),
    })]
  })
  const worn = (cell: ItemInstance | null) => {
    const info = cell && instanceInfo(rules, cell)
    return info && freezeDeep(info)
  }
  const ammoItem = inventory.ammo ? itemInfo(items, inventory.ammo.itemId) : null
  const weight = totalWeight(inventory, items)
  const capacity = statsFor ? statsFor(inventory).carryCapacity : 0
  return Object.freeze({
    gold: inventory.gold,
    pack: Object.freeze(entries),
    equipment: Object.freeze(Object.fromEntries(Object.entries(inventory.equipment).map(([slotId, cells]) => [slotId, Object.freeze(cells.map(worn))]))),
    ammo: inventory.ammo && ammoItem ? Object.freeze({ item: freezeDeep(ammoItem), quantity: inventory.ammo.quantity }) : null,
    weaponType: itemInfo(items, wornIn(inventory, weaponSlotId)?.itemId ?? '')?.weaponType ?? null,
    weight,
    capacity,
    ...(expeditionCarry && { expeditionCarry }),
    load: loadBand(weight, capacity, expeditionCarry),
  })
}

/** 只建立這一份新背包。逐列複製先前的所有實例，會讓大型存檔的還原時間隨列數平方成長。 */
function restorePack(saved: SaveInventory['pack'], rules: GearRules): PackEntry[] {
  const pack: PackEntry[] = []
  const stacks = new Map<string, number>()
  for (const entry of saved) {
    const { itemId, quantity } = entry
    if (!Object.hasOwn(rules.items, itemId)) continue
    const { timed, kind } = rules.items[itemId]
    if (timed) {
      if (entry.remainingMs === undefined) throw new Error(`限時道具缺少剩餘毫秒：${itemId}`)
      const remainingMs = Math.min(entry.remainingMs, timed.durationMs)
      if (remainingMs > 0) pack.push(...addTimed([], itemId, quantity, remainingMs))
    } else if (isStackable(kind)) {
      const index = stacks.get(itemId) ?? pack.length
      stacks.set(itemId, index)
      pack[index] = { itemId, enhancement: 0, quantity: (pack[index]?.quantity ?? 0) + quantity }
    } else {
      pack.push(...addToPack([], rules.items, itemId, quantity, legalEnhancement(rules, entry)))
    }
  }
  return pack
}

/**
 * 從存檔還原。資料表裡沒有的道具（存檔來自別的版本）直接丟掉，不讓遊戲開不起來；
 * 裝備欄位放了不屬於它的道具（欄位不符）也當作不存在，只驗欄位形狀、不重驗職業與等級，免得資料調整讓存檔作廢。
 */
export function restoreInventory(saved: SaveInventory, rules: GearRules): InventoryState {
  const { items, slots } = rules
  const pack = restorePack(saved.pack, rules)
  const fits = (cell: ItemInstance | null, slotId: string): cell is ItemInstance => {
    const info = cell === null ? null : itemInfo(items, cell.itemId)
    return info !== null && info.kind !== 'ammo' && slotIdOf(info) === slotId
  }
  const equipment = Object.fromEntries(
    Object.entries(emptyEquipment(slots)).map(([slotId, cells]) => [slotId, cells.map((_, index) => {
      const cell = saved.equipment[slotId]?.[index] ?? null
      return fits(cell, slotId) ? { itemId: cell.itemId, enhancement: legalEnhancement(rules, cell) } : null
    })]),
  )
  const ammoInfo = saved.ammo ? itemInfo(items, saved.ammo.itemId) : null
  const ammo = saved.ammo && ammoInfo?.kind === 'ammo' ? { itemId: saved.ammo.itemId, quantity: Math.min(saved.ammo.quantity, ammoInfo.ammo?.stackLimit ?? saved.ammo.quantity) } : null
  return { pack, gold: saved.gold, equipment, ammo }
}
