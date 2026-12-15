/** 裝備欄位；武器與防具各一格。 */
export const equipmentSlots = ['weapon', 'armor'] as const
export type EquipmentSlot = (typeof equipmentSlots)[number]

export type ItemKind = EquipmentSlot | 'consumable' | 'misc'

/** 稀有度由低到高；順序即珍稀程度（見 GLOSSARY「稀有度」）。 */
export const rarities = ['common', 'uncommon', 'rare', 'epic'] as const
export type Rarity = (typeof rarities)[number]

/** 裝備可以加成的衍生數值；不含 HP／MP 上限，卸下裝備時就不必處理目前 HP／MP 超過上限。 */
export const bonusKeys = ['meleeDamage', 'defense', 'meleeHit', 'dodge'] as const
export type BonusKey = (typeof bonusKeys)[number]
export type StatBonuses = Readonly<Partial<Record<BonusKey, number>>>

/**
 * 消耗品的效果：回復 HP／MP（不超過上限）、立刻傳回城鎮、重置屬性（開配點畫面，確認後才消耗）、
 * 或增加屬性點（餘燼精華：受每個角色的使用上限約束，見 growthRules.essenceLimit）。
 */
export type ItemUse =
  | { readonly kind: 'restore'; readonly hp?: number; readonly mp?: number }
  | { readonly kind: 'return-to-town' }
  | { readonly kind: 'reset-attributes' }
  | { readonly kind: 'grant-points' }

export interface ItemDef {
  readonly name: string
  readonly kind: ItemKind
  readonly rarity: Rarity
  readonly weight: number
  /** 基準價：賣給商人時依 shopRules.sellPriceRatio 折算；商人的購買價另寫在他的價目裡。 */
  readonly price: number
  readonly bonuses?: StatBonuses
  /** 角色等級低於這個值就不能使用。 */
  readonly minLevel?: number
  /** 只有消耗品有；沒有效果的消耗品不能使用。 */
  readonly use?: ItemUse
}

export type Items = Readonly<Record<string, ItemDef>>

/**
 * 固定道具（無隨機詞綴）；鍵是掉寶表與存檔引用的 id。
 * 裝備依來源排成一條成長線：商店賣的是中段貨，各練功區有自己獨有的裝備掉落（見 src/core/content.test.ts 的分區）。
 */
export const items: Items = {
  // 雜物：只拿來賣錢，價格隨怪物深度遞增。
  'ash-shell': { name: '灰燼甲殼', kind: 'misc', rarity: 'common', weight: 1, price: 2 },
  'moth-dust': { name: '飛蛾鱗粉', kind: 'misc', rarity: 'common', weight: 1, price: 4 },
  'wolf-pelt': { name: '野狼皮', kind: 'misc', rarity: 'common', weight: 2, price: 10 },
  'boar-tusk': { name: '野豬獠牙', kind: 'misc', rarity: 'uncommon', weight: 2, price: 22 },
  'imp-horn': { name: '小鬼之角', kind: 'misc', rarity: 'uncommon', weight: 1, price: 50 },
  'golem-core': { name: '熔渣核心', kind: 'misc', rarity: 'rare', weight: 3, price: 110 },
  'rusty-sword': { name: '生鏽短劍', kind: 'weapon', rarity: 'common', weight: 4, price: 12, bonuses: { meleeDamage: 2 } },
  'veil-fang': { name: '蛾翼短刃', kind: 'weapon', rarity: 'uncommon', weight: 3, price: 60, bonuses: { meleeDamage: 4, meleeHit: 4 } },
  'iron-sword': { name: '鍛鐵長劍', kind: 'weapon', rarity: 'uncommon', weight: 5, price: 90, bonuses: { meleeDamage: 5, meleeHit: 1 } },
  'wolf-fang': { name: '灰狼牙刃', kind: 'weapon', rarity: 'uncommon', weight: 4, price: 110, bonuses: { meleeDamage: 6, meleeHit: 5 } },
  'cinder-blade': { name: '餘燼長劍', kind: 'weapon', rarity: 'rare', weight: 6, price: 220, bonuses: { meleeDamage: 7, meleeHit: 3 } },
  'magma-axe': { name: '熔岩戰斧', kind: 'weapon', rarity: 'rare', weight: 9, price: 420, bonuses: { meleeDamage: 12, meleeHit: 2 } },
  'slag-maul': { name: '熔渣巨錘', kind: 'weapon', rarity: 'epic', weight: 14, price: 900, bonuses: { meleeDamage: 17 } },
  'leather-vest': { name: '皮背心', kind: 'armor', rarity: 'common', weight: 5, price: 12, bonuses: { defense: 2 } },
  'carapace-vest': { name: '甲殼護胸', kind: 'armor', rarity: 'uncommon', weight: 6, price: 60, bonuses: { defense: 4 } },
  'scale-armor': { name: '鱗片護甲', kind: 'armor', rarity: 'uncommon', weight: 8, price: 100, bonuses: { defense: 6 } },
  'charred-hide': { name: '焦炭獸皮甲', kind: 'armor', rarity: 'rare', weight: 9, price: 200, bonuses: { defense: 9, dodge: 1 } },
  'slag-mail': { name: '熔渣鎖甲', kind: 'armor', rarity: 'rare', weight: 14, price: 360, bonuses: { defense: 12, dodge: 1 } },
  'ember-plate': { name: '煉火板甲', kind: 'armor', rarity: 'epic', weight: 16, price: 700, bonuses: { defense: 16, dodge: 2 } },
  'hp-potion': { name: 'HP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', hp: 50 } },
  'greater-hp-potion': { name: '強效 HP 藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 90, use: { kind: 'restore', hp: 150 } },
  'mp-potion': { name: 'MP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', mp: 25 } },
  'return-scroll': { name: '回城卷軸', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'return-to-town' } },
  // 屬性重置道具只有商人賣（價格隨最高等級上升，見城鎮商人的價目）；餘燼精華只由地城怪物掉落。
  'attribute-reset': { name: '屬性重置道具', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 240, use: { kind: 'reset-attributes' } },
  'ember-essence': { name: '餘燼精華', kind: 'consumable', rarity: 'rare', weight: 1, price: 500, minLevel: 30, use: { kind: 'grant-points' } },
}
