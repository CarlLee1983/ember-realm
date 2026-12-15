import type { Game } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import { ammoSlotId, offhandSlotId, weaponSlotId, type SlotDef } from '../../data/equipment'
import { button, el } from './dom'
import { itemDetails } from './enhance-info'
import { itemName } from './item-parts'

/** 人形排列的網格位置（欄、列，從 1 起算）：中間一排頭、身、腳，左邊武器與手、右邊副手與飾品，彈藥放左下。多格欄位（戒指）加格號。 */
const placements: Readonly<Record<string, { readonly column: number; readonly row: number }>> = {
  cloak: { column: 1, row: 1 },
  head: { column: 2, row: 1 },
  necklace: { column: 3, row: 1 },
  [weaponSlotId]: { column: 1, row: 2 },
  body: { column: 2, row: 2 },
  [offhandSlotId]: { column: 3, row: 2 },
  hands: { column: 1, row: 3 },
  feet: { column: 2, row: 3 },
  'ring-0': { column: 3, row: 3 },
  [ammoSlotId]: { column: 1, row: 4 },
  'ring-1': { column: 3, row: 4 },
}

/** 欄位與格號對應的鍵：同欄位有幾格就各一個（戒指 ring-0、ring-1），也是測試識別 slot-<鍵> 的來源。 */
const keyOf = (slot: SlotDef, index: number) => (slot.capacity > 1 ? `${slot.id}-${index}` : slot.id)

/** 目前手上的武器是不是雙手握法：這時副手格被占用，不能放東西。 */
function holdsTwoHanded(game: Game, inventory: InventorySnapshot): boolean {
  const weaponType = inventory.equipment[weaponSlotId]?.[0]?.weaponType
  return weaponType !== undefined && game.weaponTypes[weaponType]?.grip === 'two-handed'
}

/**
 * 裝備欄的人形排列：十格裝備（戒指兩格）加彈藥欄，每格顯示欄位名、穿著的道具（或「（空）」）與卸下按鈕。
 * 雙手武器在手上時副手格顯示被占用。卸下只送指令，結果由背包視窗的訊息欄顯示。
 */
export function equipmentDoll(game: Game, inventory: InventorySnapshot, unequip: (slotId: string, index: number | undefined) => void): HTMLElement {
  const twoHanded = holdsTwoHanded(game, inventory)

  function cell(slot: SlotDef, index: number): HTMLElement {
    const key = keyOf(slot, index)
    const label = slot.capacity > 1 ? `${slot.name}${index + 1}` : slot.name
    const isAmmo = slot.id === ammoSlotId
    const worn = isAmmo ? inventory.ammo : null
    const item = isAmmo ? (worn?.item ?? null) : (inventory.equipment[slot.id]?.[index] ?? null)
    const occupied = slot.id === offhandSlotId && twoHanded && item === null
    const place = placements[key]
    const content = item ? itemName(item, worn?.quantity ?? 1) : el('span', { class: occupied ? 'occupied' : 'empty' }, occupied ? '（雙手武器占用）' : '（空）')
    const action = item ? [button('卸下', `卸下${label}`, () => unequip(slot.id, isAmmo ? undefined : index))] : []
    return el(
      'div',
      { class: occupied ? 'doll-slot occupied' : 'doll-slot', 'data-testid': `slot-${key}`, ...(place ? { style: `grid-column: ${place.column}; grid-row: ${place.row}` } : {}) },
      el('span', { class: 'slot' }, label),
      content,
      ...(item && !isAmmo ? itemDetails(game, item) : []),
      ...action,
    )
  }

  return el('div', { class: 'equipment-doll', 'data-testid': 'equipment-doll' }, ...game.equipmentSlots.flatMap(slot => Array.from({ length: slot.capacity }, (_, index) => cell(slot, index))))
}
