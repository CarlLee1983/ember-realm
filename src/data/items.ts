/** 裝備欄位；武器與防具各一格。 */
export const equipmentSlots = ['weapon', 'armor'] as const
export type EquipmentSlot = (typeof equipmentSlots)[number]

export type ItemKind = EquipmentSlot | 'consumable' | 'misc'

/** 稀有度由低到高；順序即珍稀程度（見 GLOSSARY「稀有度」）。 */
export const rarities = ['common', 'uncommon', 'rare', 'epic'] as const
export type Rarity = (typeof rarities)[number]

/** 裝備可以加成的衍生數值；不含 HP／MP 上限，卸下裝備時就不必處理目前 HP／MP 超過上限。 */
export const bonusKeys = ['attack', 'defense', 'hit', 'dodge'] as const
export type BonusKey = (typeof bonusKeys)[number]
export type StatBonuses = Readonly<Partial<Record<BonusKey, number>>>

/** 消耗品的效果：回復 HP／MP（不超過上限），或立刻傳回城鎮。 */
export type ItemUse = { readonly kind: 'restore'; readonly hp?: number; readonly mp?: number } | { readonly kind: 'return-to-town' }

export interface ItemDef {
  readonly name: string
  readonly kind: ItemKind
  readonly rarity: Rarity
  readonly weight: number
  /** 基準價：賣給商人時依 shopRules.sellPriceRatio 折算；商人的購買價另寫在他的價目裡。 */
  readonly price: number
  readonly bonuses?: StatBonuses
  /** 只有消耗品有；沒有效果的消耗品不能使用。 */
  readonly use?: ItemUse
}

export type Items = Readonly<Record<string, ItemDef>>

/** 固定道具（無隨機詞綴）；鍵是掉寶表與存檔引用的 id。目前是佔位資料，數值平衡在 ticket 13 調整。 */
export const items: Items = {
  'ash-shell': { name: '灰燼甲殼', kind: 'misc', rarity: 'common', weight: 1, price: 2 },
  'rusty-sword': { name: '生鏽短劍', kind: 'weapon', rarity: 'common', weight: 4, price: 10, bonuses: { attack: 2 } },
  'leather-vest': { name: '皮背心', kind: 'armor', rarity: 'common', weight: 5, price: 12, bonuses: { defense: 2 } },
  'cinder-blade': { name: '餘燼長劍', kind: 'weapon', rarity: 'rare', weight: 6, price: 120, bonuses: { attack: 7, hit: 3 } },
  'ember-plate': { name: '煉火板甲', kind: 'armor', rarity: 'epic', weight: 12, price: 300, bonuses: { defense: 8, dodge: 2 } },
  'moth-dust': { name: '飛蛾鱗粉', kind: 'misc', rarity: 'common', weight: 1, price: 3 },
  'wolf-pelt': { name: '野狼皮', kind: 'misc', rarity: 'common', weight: 2, price: 8 },
  'boar-tusk': { name: '野豬獠牙', kind: 'misc', rarity: 'uncommon', weight: 2, price: 15 },
  'imp-horn': { name: '小鬼之角', kind: 'misc', rarity: 'uncommon', weight: 1, price: 60 },
  'golem-core': { name: '熔渣核心', kind: 'misc', rarity: 'rare', weight: 3, price: 120 },
  'iron-sword': { name: '鐵劍', kind: 'weapon', rarity: 'uncommon', weight: 5, price: 45, bonuses: { attack: 4, hit: 1 } },
  'scale-armor': { name: '鱗片護甲', kind: 'armor', rarity: 'uncommon', weight: 8, price: 70, bonuses: { defense: 5 } },
  'magma-axe': { name: '熔岩戰斧', kind: 'weapon', rarity: 'rare', weight: 9, price: 220, bonuses: { attack: 11, hit: 2 } },
  'slag-mail': { name: '熔渣鎖甲', kind: 'armor', rarity: 'rare', weight: 14, price: 260, bonuses: { defense: 10, dodge: 1 } },
  'hp-potion': { name: 'HP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', hp: 50 } },
  'mp-potion': { name: 'MP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', mp: 25 } },
  'return-scroll': { name: '回城卷軸', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'return-to-town' } },
}
