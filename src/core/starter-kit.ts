import type { StarterKit } from '../data/starter-kit'
import { checkHotbarData } from './hotbar'
import { addItem, type InventoryState } from './inventory'
import { itemInfo, type Items } from './items'
import type { Skills } from './skills'

export type { StarterKit }

/** 起始配備引用的道具與快捷欄內容都要在資料表裡，快捷欄的技能只能是這個職業的起手技能；不合就是資料錯誤。 */
export function checkStarterKit(kit: StarterKit, items: Items, skills: Skills, starterSkills: readonly string[]): void {
  for (const { itemId } of kit.items) if (!itemInfo(items, itemId)) throw new Error(`起始配備的道具不存在：${itemId}`)
  checkHotbarData(kit.hotbar, skills, items, starterSkills)
}

/** 新角色的金幣與道具放進背包。 */
export function giveStarterKit(inventory: InventoryState, items: Items, kit: StarterKit): InventoryState {
  const stocked = kit.items.reduce((state, { itemId, quantity }) => addItem(state, items, itemId, quantity), inventory)
  return { ...stocked, gold: stocked.gold + kit.gold }
}
