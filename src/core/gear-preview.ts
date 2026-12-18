import { instanceInfo } from './enhancement'
import { checkWear, type WearRejection } from './equipment'
import { freezeDeep } from './events'
import { statsIfEquipped, targetCell, wornIn } from './inventory'
import { itemInfo, slotIdOf, type ItemInfo } from './items'
import { classOf, statsWith, type Session } from './session'
import type { DerivedStats } from './stats'

export interface EquipmentPreview {
  readonly slot: string
  readonly index: number
  readonly current: ItemInfo | null
  readonly reason: WearRejection | null
  readonly stats: DerivedStats | null
}

export function previewEquipment(s: Session, itemId: string): EquipmentPreview | null {
  const { character, inventory, gear } = s
  const info = itemInfo(gear.items, itemId)
  if (!character || !info) return null
  const slot = slotIdOf(info)
  if (!slot) return null
  const index = targetCell(inventory, slot)
  const worn = wornIn(inventory, slot, index)
  const current = info.kind === 'ammo' && inventory.ammo ? itemInfo(gear.items, inventory.ammo.itemId) : worn && instanceInfo(gear, worn)
  const reason = checkWear(info, inventory, gear, { classId: character.classId, classDef: classOf(s, character), level: character.level })
  const stats = reason ? null : statsIfEquipped(inventory, held => statsWith(s, character, held), info)
  return freezeDeep({ slot, index, current, reason, stats })
}
