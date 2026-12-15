import { bonusKeys, rarities, type EquipmentSlot, type ItemKind, type Items, type Rarity, type StatBonuses } from '../data/items'
import { lootRules } from '../data/loot'

export { bonusKeys, equipmentSlots, rarities, type EquipmentSlot, type ItemKind, type Items, type Rarity, type StatBonuses } from '../data/items'

/** 快照與事件裡的道具資料：自成一份，畫面不必再查資料表。 */
export interface ItemInfo {
  readonly id: string
  readonly name: string
  readonly kind: ItemKind
  readonly rarity: Rarity
  readonly weight: number
  readonly price: number
  readonly bonuses: StatBonuses
  /** 最低使用等級；沒有限制時不帶。 */
  readonly minLevel?: number
}

/** 事件與掉落指稱一件道具的方式：id、名稱、稀有度（畫面據此上色，不必再查資料表）。 */
export interface ItemRef {
  readonly itemId: string
  readonly name: string
  readonly rarity: Rarity
}

export function itemRef({ id, name, rarity }: ItemInfo): ItemRef {
  return { itemId: id, name, rarity }
}

/** 資料表裡沒有這個 id 時回傳 null（存檔來自別的版本、被竄改）。 */
export function itemInfo(items: Items, id: string): ItemInfo | null {
  const def = items[id]
  if (!def) return null
  const { name, kind, rarity, weight, price, bonuses = {}, minLevel } = def
  return { id, name, kind, rarity, weight, price, bonuses: { ...bonuses }, ...(minLevel === undefined ? {} : { minLevel }) }
}

/** 武器與防具能穿在身上；其他種類回傳 null。 */
export function slotOf(kind: ItemKind): EquipmentSlot | null {
  return kind === 'weapon' || kind === 'armor' ? kind : null
}

/** 裝備一件一格、不疊放；消耗品與雜物同種疊在一起。 */
export function isStackable(kind: ItemKind): boolean {
  return slotOf(kind) === null
}

/** 稀有度達到特別訊息的門檻（見 lootRules.notableRarity）。 */
export function isNotable(rarity: Rarity): boolean {
  return rarities.indexOf(rarity) >= rarities.indexOf(lootRules.notableRarity)
}

export function sumBonuses(equipped: readonly ItemInfo[]): StatBonuses {
  const sum = (key: (typeof bonusKeys)[number]) => equipped.reduce((total, item) => total + (item.bonuses[key] ?? 0), 0)
  return Object.fromEntries(bonusKeys.map(key => [key, sum(key)])) as StatBonuses
}
