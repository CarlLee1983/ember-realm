import { ammoSlotId, type ArmorMaterial, type EnhanceClass } from '../data/equipment'
import { rarities, type AmmoDef, type ItemDef, type ItemKind, type Items, type Rarity, type StatBonuses } from '../data/items'
import { lootRules } from '../data/loot'

export { rarities, type AmmoDef, type ItemKind, type Items, type Rarity, type StatBonuses } from '../data/items'

/** 快照與事件裡的道具資料：自成一份，畫面不必再查資料表。 */
export interface ItemInfo {
  readonly id: string
  readonly name: string
  readonly kind: ItemKind
  readonly rarity: Rarity
  readonly weight: number
  readonly price: number
  /** 道具資料的加成；快照與事件裡的實例已加上強化階給的加成（見 instanceInfo）。 */
  readonly bonuses: StatBonuses
  /** 強化階；堆疊型道具恆為 0。 */
  readonly enhancement: number
  /** 最低使用等級；沒有限制時不帶。 */
  readonly minLevel?: number
  /** 只有強化卷軸才帶：能強化哪一類的裝備，以及是不是熾燃卷軸。 */
  readonly enhanceClass?: EnhanceClass
  readonly blaze?: boolean
  /** 以下只有對應的道具才帶：穿戴欄位、武器類型、防具材質、專屬職業、武器覆寫的射程與間隔、彈藥資料。 */
  readonly slot?: string
  readonly weaponType?: string
  readonly armorMaterial?: ArmorMaterial
  readonly classRestriction?: readonly string[]
  /** 綁定（不能賣、存、丟）的道具才帶；任務道具視同綁定。 */
  readonly bound?: true
  /** 任務道具才帶：只為等級任務存在，沒有使用效果。 */
  readonly quest?: true
  readonly range?: number
  readonly intervalMs?: number
  readonly ammo?: AmmoDef
}

/** 一件道具實例：道具 id 加強化階（堆疊型道具恆為 0）；兩者都相同的實例完全可互換，所以不另設編號。 */
export interface ItemInstance {
  readonly itemId: string
  readonly enhancement: number
}

/** 事件與掉落指稱一件道具的方式：id、強化階、名稱、稀有度（畫面據此上色，不必再查資料表）。 */
export interface ItemRef extends ItemInstance {
  readonly name: string
  readonly rarity: Rarity
}

export function itemRef({ id, name, rarity, enhancement }: Pick<ItemInfo, 'id' | 'name' | 'rarity' | 'enhancement'>): ItemRef {
  return { itemId: id, enhancement, name, rarity }
}

/** 顯示名稱：強化階大於 0 時為「+N 名稱」。 */
export function enhancedName({ name, enhancement }: Pick<ItemInfo, 'name' | 'enhancement'>): string {
  return enhancement > 0 ? `+${enhancement} ${name}` : name
}

/** 資料表裡沒有這個 id 時回傳 null（存檔來自別的版本、被竄改）。 */
export function itemInfo(items: Items, id: string): ItemInfo | null {
  if (!Object.hasOwn(items, id)) return null
  const def = items[id]
  if (!def) return null
  const { name, kind, rarity, weight, price, bonuses = {}, minLevel, use, quest, slot, weaponType, armorMaterial, classRestriction, range, intervalMs, ammo } = def
  return {
    id,
    name,
    kind,
    rarity,
    weight,
    price,
    bonuses: { ...bonuses },
    enhancement: 0,
    ...(minLevel === undefined ? {} : { minLevel }),
    ...(use?.kind === 'enhance' ? { enhanceClass: use.enhanceClass, blaze: use.blaze === true } : {}),
    ...(slot === undefined ? {} : { slot }),
    ...(weaponType === undefined ? {} : { weaponType }),
    ...(armorMaterial === undefined ? {} : { armorMaterial }),
    ...(classRestriction === undefined ? {} : { classRestriction: [...classRestriction] }),
    ...(isBound(def) ? { bound: true as const } : {}),
    ...(quest === undefined ? {} : { quest }),
    ...(range === undefined ? {} : { range }),
    ...(intervalMs === undefined ? {} : { intervalMs }),
    ...(ammo === undefined ? {} : { ammo: { ...ammo, ...(ammo.onHit === undefined ? {} : { onHit: { ...ammo.onHit } }) } }),
  }
}

/** 綁定的道具不能賣、存、丟；任務道具視同綁定。 */
export function isBound({ bound, quest }: Pick<ItemDef, 'bound' | 'quest'>): boolean {
  return bound === true || quest === true
}

/** 這件道具該穿在哪個欄位：武器與防具看資料的 slot，彈藥一律放彈藥欄；不能穿戴的回傳 null。 */
export function slotIdOf(info: Pick<ItemInfo, 'kind' | 'slot'>): string | null {
  if (info.kind === 'ammo') return ammoSlotId
  return (info.kind === 'weapon' || info.kind === 'armor') && info.slot !== undefined ? info.slot : null
}

/** 裝備一件一格、不疊放；消耗品、彈藥與雜物同種疊在一起。 */
export function isStackable(kind: ItemKind): boolean {
  return kind !== 'weapon' && kind !== 'armor'
}

/** 稀有度達到特別訊息的門檻（見 lootRules.notableRarity）。 */
export function isNotable(rarity: Rarity): boolean {
  return rarities.indexOf(rarity) >= rarities.indexOf(lootRules.notableRarity)
}
