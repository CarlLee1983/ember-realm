import type { CharacterSnapshot } from '../../core/character'
import { gripConflict, usableBy } from '../../core/equipment'
import type { Game } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import { slotIdOf, type ItemInfo } from '../../core/items'
import { offhandSlotId, weaponSlotId } from '../../data/equipment'

/** 背包預覽依核心的職業、等級、握法順序說明第一個穿戴限制。 */
export function bagWearWarning(game: Game, character: CharacterSnapshot, equipment: InventorySnapshot['equipment'], item: ItemInfo) {
  if (!slotIdOf(item)) return
  const { classId, level } = character
  if (!usableBy(item, { classId, level, classDef: game.classes[classId] })) {
    return { label: '職業不符', detail: '職業不符　' + character.className + '不能裝備這件道具' }
  }
  if (item.minLevel !== undefined && level < item.minLevel) {
    return { label: '等級不足', detail: `等級不足　需要 Lv.${item.minLevel}（目前 Lv.${level}）` }
  }
  if (gripConflict(item, equipment[weaponSlotId]?.[0] ?? null, !!equipment[offhandSlotId]?.[0], game.weaponTypes)) {
    return item.slot === weaponSlotId
      ? { label: '握法衝突', detail: '請先卸下副手，再換雙手武器' }
      : { label: '握法衝突', detail: '請先卸下雙手武器，再裝副手' }
  }
}
