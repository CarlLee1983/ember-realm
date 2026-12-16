import type { StarterKit } from '../data/starter-kit'
import { ammoSlotId } from '../data/equipment'
import { equipItem, type GearRules, type Wearer } from './equipment'
import { checkHotbarData } from './hotbar'
import { addItem, type InventoryState } from './inventory'
import { itemInfo, slotIdOf, type Items } from './items'
import type { Skills } from './skills'

export type { StarterKit }

/** 起始配備引用的道具與快捷欄內容都要在資料表裡，快捷欄的技能只能是這個職業的起手技能；不合就是資料錯誤。 */
export function checkStarterKit(kit: StarterKit, items: Items, skills: Skills, starterSkills: readonly string[]): void {
  const listed = [...kit.items.map(({ itemId }) => itemId), ...(kit.equipped ?? []), ...(kit.ammo ? [kit.ammo.itemId] : [])]
  for (const itemId of listed) if (!itemInfo(items, itemId)) throw new Error(`起始配備的道具不存在：${itemId}`)
  checkHotbarData(kit.hotbar, skills, items, starterSkills)
}

/** 這個職業的起始配備穿上身：武器防具照道具的欄位穿，箭放進彈藥欄；穿不上就是資料錯誤。 */
function dress(stocked: InventoryState, rules: GearRules, wearer: Wearer): InventoryState {
  const { equipped = [], ammo } = wearer.classDef.starterKit
  const wear = (state: InventoryState, itemId: string, slotId: string | null, quantity: number) => {
    const info = itemInfo(rules.items, itemId)
    const target = slotId ?? (info ? slotIdOf(info) : null)
    const index = Math.max(0, (state.equipment[target ?? ''] ?? []).indexOf(null))
    const worn = target === null ? null : equipItem(addItem(state, rules.items, itemId, quantity), rules, wearer, itemId, target, index)
    if (!worn?.ok) throw new Error(`起始配備的裝備穿不上：${wearer.classId} → ${itemId}（${worn?.reason ?? 'not-equippable'}）`)
    return worn.inventory
  }
  const dressed = equipped.reduce((state, itemId) => wear(state, itemId, null, 1), stocked)
  return ammo ? wear(dressed, ammo.itemId, ammoSlotId, ammo.quantity) : dressed
}

/** 新角色的金幣、道具與起始裝備；裝備與彈藥直接穿好，其餘道具放進背包。 */
export function giveStarterKit(inventory: InventoryState, rules: GearRules, wearer: Wearer): InventoryState {
  const { items, gold } = wearer.classDef.starterKit
  const stocked = items.reduce((state, { itemId, quantity }) => addItem(state, rules.items, itemId, quantity), inventory)
  const dressed = dress(stocked, rules, wearer)
  return { ...dressed, gold: dressed.gold + gold }
}
