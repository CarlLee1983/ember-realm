import { characterRules } from '../data/character'
import type { ClassDef } from '../data/classes'
import { ammoSlotId, offhandSlotId, weaponSlotId, type AmmoCategory } from '../data/equipment'
import { bonusKeys } from '../data/items'
import type { DamageClass, Grip, WeaponTypes } from '../data/weapons'
import type { DerivedStats, DerivedStatKey } from './stats'
import type { GameEvent } from './events'
import { effectiveBonuses, instanceInfo, type EnhancementRules } from './enhancement'
import { addItem, countInPack, removeItem, wornIn, wornInstances, type InventoryRejection, type InventoryState } from './inventory'
import { itemInfo, itemRef, slotIdOf, type ItemInfo, type Items } from './items'

/** 穿脫裝備需要知道的資料表。 */
export interface GearRules extends EnhancementRules {
  readonly weaponTypes: WeaponTypes
}

/** 穿裝備的人：職業與等級決定能不能穿。 */
export interface Wearer {
  readonly classId: string
  readonly classDef: ClassDef
  readonly level: number
}

/** slot-mismatch：欄位不符；class-not-allowed：職業不能用（武器類型、防具材質或專屬職業）；level-too-low：低於道具最低等級；offhand-occupied：握法衝突。 */
export type EquipRejection = InventoryRejection | 'slot-mismatch' | WearRejection
export type WearRejection = 'class-not-allowed' | 'level-too-low' | 'offhand-occupied'

export type EquipChange =
  | { readonly ok: true; readonly inventory: InventoryState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly reason: EquipRejection }

/** 目前手上武器決定的出手方式；徒手是近戰、普攻間隔用 characterRules。 */
export interface WeaponProfile {
  /** 武器類型 id；徒手為 null。 */
  readonly typeId: string | null
  readonly grip: Grip
  readonly damageClass: DamageClass
  readonly intervalMs: number
  /** 射程（格），近戰為 1。 */
  readonly range: number
  /** 出手要吃的彈藥類別；不吃彈藥為 undefined。 */
  readonly ammo: AmmoCategory | undefined
}

const bareHanded: WeaponProfile = { typeId: null, grip: 'one-handed', damageClass: 'melee', intervalMs: characterRules.attackIntervalMs, range: 1, ammo: undefined }

function weaponInfo(inventory: InventoryState, items: Items): ItemInfo | null {
  const worn = wornIn(inventory, weaponSlotId)
  return worn === null ? null : itemInfo(items, worn.itemId)
}

/** 手上武器的類型與個別覆寫（攻擊間隔）合併後的出手方式。 */
export function weaponProfile(inventory: InventoryState, { items, weaponTypes }: Pick<GearRules, 'items' | 'weaponTypes'>): WeaponProfile {
  const info = weaponInfo(inventory, items)
  const type = info?.weaponType === undefined ? undefined : weaponTypes[info.weaponType]
  if (!info || !type) return bareHanded
  return { typeId: info.weaponType ?? null, grip: type.grip, damageClass: type.damageClass, intervalMs: info.intervalMs ?? type.intervalMs, range: info.range ?? type.range, ammo: type.ammo }
}

/** 身上所有裝備提供的衍生數值加成（含強化階給的）：武器攻擊與命中依手上武器的傷害類別併入近戰或遠程那一組，其餘照鍵相加。 */
export function equipmentBonuses(inventory: InventoryState, rules: GearRules): Partial<DerivedStats> {
  const ranged = weaponProfile(inventory, rules).damageClass === 'ranged'
  const totals: Partial<Record<DerivedStatKey, number>> = {}
  const add = (key: DerivedStatKey, value: number) => {
    totals[key] = (totals[key] ?? 0) + value
  }
  for (const instance of wornInstances(inventory)) {
    const bonuses = effectiveBonuses(rules, instance)
    for (const key of bonusKeys) {
      const value = bonuses[key] ?? 0
      if (key === 'weaponAttack') add(ranged ? 'rangedDamage' : 'meleeDamage', value)
      else if (key === 'weaponHit') add(ranged ? 'rangedHit' : 'meleeHit', value)
      else add(key, value)
    }
  }
  return totals
}

export function usableBy(info: ItemInfo, { classId, classDef }: Wearer): boolean {
  if (info.classRestriction && !info.classRestriction.includes(classId)) return false
  if (info.weaponType !== undefined && !classDef.weaponTypes.includes(info.weaponType)) return false
  return info.armorMaterial === undefined || classDef.armorMaterials.includes(info.armorMaterial)
}

/** 握法衝突：雙手武器要求副手空著，副手有東西時手上不能是雙手武器。 */
export function gripConflict(info: ItemInfo, weapon: ItemInfo | null, hasOffhand: boolean, weaponTypes: WeaponTypes): boolean {
  const twoHanded = (item: ItemInfo | null) => item?.weaponType !== undefined && weaponTypes[item.weaponType]?.grip === 'two-handed'
  if (info.slot === weaponSlotId) return hasOffhand && twoHanded(info)
  return info.slot === offhandSlotId && twoHanded(weapon)
}

/** 穿上前的檢查，依序是欄位、職業可用、等級、握法；通過回傳 null。 */
export function checkWear(info: ItemInfo, inventory: InventoryState, rules: GearRules, wearer: Wearer): WearRejection | null {
  if (!usableBy(info, wearer)) return 'class-not-allowed'
  if (info.minLevel !== undefined && wearer.level < info.minLevel) return 'level-too-low'
  const weapon = info.slot === offhandSlotId ? weaponInfo(inventory, rules.items) : null
  return gripConflict(info, weapon, wornIn(inventory, offhandSlotId) !== null, rules.weaponTypes) ? 'offhand-occupied' : null
}

function worn(info: ItemInfo, slot: string, index: number, quantity: number, kind: 'equipped' | 'unequipped'): readonly GameEvent[] {
  return [{ type: kind, slot, index, quantity, ...itemRef(info) }, { type: 'save-due' }]
}

/** 彈藥欄穿上：從背包整疊移入（不超過一疊的上限，多的留在背包）；原有不同種的箭整疊回背包，同種就併進去。 */
function equipAmmo(inventory: InventoryState, items: Items, info: ItemInfo): EquipChange {
  const inSlot = inventory.ammo?.itemId === info.id ? inventory.ammo.quantity : 0
  const moved = Math.min(countInPack(inventory.pack, info.id), (info.ammo?.stackLimit ?? 0) - inSlot)
  const removed = moved > 0 ? removeItem(inventory, info.id, moved) : null
  if (!removed) return { ok: false, reason: 'invalid-quantity' }
  const previous = inventory.ammo
  const returned = previous && previous.itemId !== info.id ? addItem(removed, items, previous.itemId, previous.quantity) : removed
  return { ok: true, inventory: { ...returned, ammo: { itemId: info.id, quantity: inSlot + moved } }, events: worn(info, ammoSlotId, 0, moved, 'equipped') }
}

/** 穿上背包裡的一件裝備實例（道具 id 加強化階，缺省 0；戒指帶第幾格）；該格原有的裝備回到背包。握法衝突不自動卸下。 */
export function equipItem(inventory: InventoryState, rules: GearRules, wearer: Wearer, itemId: string, slotId: string, index: number, enhancement = 0): EquipChange {
  const { items, slots } = rules
  const info = instanceInfo(rules, { itemId, enhancement })
  if (!info || countInPack(inventory.pack, itemId, enhancement) === 0) return { ok: false, reason: 'item-not-found' }
  const target = slotIdOf(info)
  if (!target) return { ok: false, reason: 'not-equippable' }
  const capacity = slots.find(slot => slot.id === slotId)?.capacity ?? 0
  if (target !== slotId || !Number.isInteger(index) || index < 0 || index >= capacity) return { ok: false, reason: 'slot-mismatch' }
  const refused = checkWear(info, inventory, rules, wearer)
  if (refused) return { ok: false, reason: refused }
  if (slotId === ammoSlotId) return equipAmmo(inventory, items, info)
  const removed = removeItem(inventory, itemId, 1, enhancement)
  if (!removed) return { ok: false, reason: 'item-not-found' }
  const previous = wornIn(inventory, slotId, index)
  const cells = (inventory.equipment[slotId] ?? []).map((cell, at) => (at === index ? { itemId, enhancement } : cell))
  const dressed = { ...removed, equipment: { ...removed.equipment, [slotId]: cells } }
  return { ok: true, inventory: previous ? addItem(dressed, items, previous.itemId, 1, previous.enhancement) : dressed, events: worn(info, slotId, index, 1, 'equipped') }
}

/** 卸下一格裝備；彈藥欄整疊回背包。 */
export function unequipItem(inventory: InventoryState, rules: GearRules, slotId: string, index: number): EquipChange {
  const { items } = rules
  if (slotId === ammoSlotId) {
    const stack = inventory.ammo
    const info = stack && itemInfo(items, stack.itemId)
    if (!stack || !info) return { ok: false, reason: 'nothing-equipped' }
    return { ok: true, inventory: { ...addItem(inventory, items, stack.itemId, stack.quantity), ammo: null }, events: worn(info, ammoSlotId, 0, stack.quantity, 'unequipped') }
  }
  const cells = inventory.equipment[slotId]
  if (!cells || !Number.isInteger(index) || index < 0 || index >= cells.length) return { ok: false, reason: 'slot-mismatch' }
  const cell = cells[index] ?? null
  const info = cell && instanceInfo(rules, cell)
  if (!cell || !info) return { ok: false, reason: 'nothing-equipped' }
  const bare = { ...inventory, equipment: { ...inventory.equipment, [slotId]: cells.map((other, at) => (at === index ? null : other)) } }
  return { ok: true, inventory: addItem(bare, items, cell.itemId, 1, cell.enhancement), events: worn(info, slotId, index, 1, 'unequipped') }
}

/** 資料表的一致性（開局檢查）：結構性欄位都在、道具的欄位與武器類型與材質都存在、職業引用的武器類型都存在；不合就丟例外。專屬職業引用的職業 id 由內容測試檢查。 */
export function checkGearData(rules: GearRules, classes: Readonly<Record<string, ClassDef>>): void {
  const { items, slots, weaponTypes } = rules
  for (const id of [weaponSlotId, offhandSlotId, ammoSlotId]) if (!slots.some(slot => slot.id === id)) throw new Error(`裝備欄位缺少必要的欄位：${id}`)
  for (const [id, def] of Object.entries(items)) {
    const slot = def.slot === undefined ? undefined : slots.find(other => other.id === def.slot)
    if (def.kind === 'weapon' && (def.slot !== weaponSlotId || !def.weaponType || !weaponTypes[def.weaponType])) throw new Error(`武器的欄位或武器類型不對：${id}`)
    if (def.kind === 'armor' && (!slot || slot.id === weaponSlotId || slot.id === ammoSlotId || slot.material !== (def.armorMaterial !== undefined))) throw new Error(`防具的欄位或材質不對：${id}`)
    if (def.kind === 'ammo' && !def.ammo) throw new Error(`彈藥缺少彈藥資料：${id}`)
  }
  for (const [id, classDef] of Object.entries(classes)) {
    for (const type of classDef.weaponTypes) if (!weaponTypes[type]) throw new Error(`職業引用了未知的武器類型：${id} → ${type}`)
  }
}
