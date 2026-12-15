import type { AmmoCategory, ArmorMaterial, EnhanceClass } from './equipment'
import type { OnHitStatus } from './status'
import { teleportRules } from './teleport'

export type ItemKind = 'weapon' | 'armor' | 'ammo' | 'consumable' | 'misc'

/** 稀有度由低到高；順序即珍稀程度（見 GLOSSARY「稀有度」）。 */
export const rarities = ['common', 'uncommon', 'rare', 'epic'] as const
export type Rarity = (typeof rarities)[number]

/**
 * 裝備可以加成的數值。武器攻擊與武器命中只給武器用，併入哪一組由武器類型的傷害類別決定（見 GLOSSARY「武器類型」）；
 * 其餘是明確的衍生數值鍵，含 HP／MP 上限：卸下裝備時目前 HP／MP 夾到新上限，存檔驗證的上限也算進裝備加成。
 */
export const bonusKeys = [
  'weaponAttack',
  'weaponHit',
  'meleeDamage',
  'meleeHit',
  'rangedDamage',
  'rangedHit',
  'dodge',
  'defense',
  'hpMax',
  'hpRegen',
  'magicDamage',
  'mpMax',
  'mpRegen',
  'magicResist',
  'attackSpeed',
  'moveSpeed',
  'damageReduction',
] as const
export type BonusKey = (typeof bonusKeys)[number]
export type StatBonuses = Readonly<Partial<Record<BonusKey, number>>>

/**
 * 消耗品的效果：回復 HP／MP（不超過上限）、立刻傳回城鎮、重置屬性（開配點畫面，確認後才消耗）、
 * 增加屬性點（餘燼精華：受每個角色的使用上限約束，見 growthRules.essenceLimit）、
 * 強化裝備（強化卷軸：沒有直接的效果，要用 enhance 指令指定目標；blaze 是熾燃卷軸，成功時一次加 1 到 3 階），
 * 學會一個技能（技能書：職業、最低學習等級與是否已學過的檢查見 src/core/learning.ts），
 * 或開啟傳送清單（限時傳送道具：不消耗、不改狀態，只通知畫面開視窗，真正的傳送是指令 `teleport`）。
 */
export type ItemUse =
  | { readonly kind: 'restore'; readonly hp?: number; readonly mp?: number }
  | { readonly kind: 'return-to-town' }
  /** 食物：補回固定的飽食度（補到上限為止；已滿不能吃）。 */
  | { readonly kind: 'eat'; readonly satiety: number }
  | { readonly kind: 'reset-attributes' }
  | { readonly kind: 'grant-points' }
  | { readonly kind: 'enhance'; readonly enhanceClass: EnhanceClass; readonly blaze?: true }
  | { readonly kind: 'learn-skill'; readonly skillId: string }
  | { readonly kind: 'open-teleport' }

export interface AmmoDef {
  readonly category: AmmoCategory
  /** 命中時追加的傷害。 */
  readonly damage: number
  /** 彈藥欄一疊最多放幾支。 */
  readonly stackLimit: number
  /** 命中（且怪物沒死）時依機率施加的狀態；成功率走狀態成功率公式（見 OnHitStatus）。 */
  readonly onHit?: OnHitStatus
}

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
  /** 招牌技能書暫放在掉寶表（暫放，等級任務階段移除）：等級任務上線後改由任務給，屆時刪掉這個標記並把書移出掉寶表。 */
  readonly interimDrop?: true
  /** 綁定：不能賣給商人、存倉庫或丟棄，所以只會留在背包裡。 */
  readonly bound?: true
  /**
   * 任務道具（見 GLOSSARY）：只為等級任務存在，視同綁定（不能賣、存、丟），也沒有使用效果；有重量。
   * 它在掉寶表裡的條目只在進行中的收集任務還沒收集夠時才抽，機率不受稀有度的機率帶約束。
   */
  readonly quest?: true
  /** 限時道具：每個實例各帶剩餘的遊戲毫秒，只由遊戲時間扣減，歸零就消失（見 src/core/timed-items.ts）；不疊放。 */
  readonly timed?: { readonly durationMs: number }
  /** 穿在哪個欄位（EquipmentSlots 的 id）；武器與防具必填，彈藥一律放彈藥欄。 */
  readonly slot?: string
  /** 武器類型 id（WeaponTypes 的鍵）；只有武器有。 */
  readonly weaponType?: string
  /** 防具材質；穿在要求材質的欄位的防具必填。 */
  readonly armorMaterial?: ArmorMaterial
  /** 專屬職業；有填就只有清單內的職業能穿。 */
  readonly classRestriction?: readonly string[]
  /** 覆寫所屬強化類別的安全線（見 EnhancementData）；沒給就用類別的安全線。 */
  readonly safeLevel?: number
  /** 覆寫武器類型的預設射程與攻擊間隔。 */
  readonly range?: number
  readonly intervalMs?: number
  /** 只有彈藥有。 */
  readonly ammo?: AmmoDef
}

export type Items = Readonly<Record<string, ItemDef>>

/**
 * 固定道具（無隨機詞綴）；鍵是掉寶表與存檔引用的 id。
 * 裝備依來源排成一條成長線：商店賣的是中段貨，各練功區有自己獨有的目標裝備（見 src/data/zones.ts）。
 */
export const items: Items = {
  // 雜物：只拿來賣錢，價格隨怪物深度遞增。
  'ash-shell': { name: '灰燼甲殼', kind: 'misc', rarity: 'common', weight: 1, price: 2 },
  'moth-dust': { name: '飛蛾鱗粉', kind: 'misc', rarity: 'common', weight: 1, price: 4 },
  'wolf-pelt': { name: '野狼皮', kind: 'misc', rarity: 'common', weight: 2, price: 10 },
  'boar-tusk': { name: '野豬獠牙', kind: 'misc', rarity: 'common', weight: 2, price: 22 },
  'imp-horn': { name: '小鬼之角', kind: 'misc', rarity: 'common', weight: 1, price: 50 },
  'golem-core': { name: '熔渣核心', kind: 'misc', rarity: 'common', weight: 3, price: 110 },
  'rusty-sword': { name: '生鏽短劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'common', weight: 4, price: 12, bonuses: { weaponAttack: 2 } },
  'veil-fang': { name: '蛾翼短刃', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 3, price: 90, minLevel: 5, bonuses: { weaponAttack: 6, weaponHit: 4 } },
  'iron-sword': { name: '鍛鐵長劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'uncommon', weight: 5, price: 90, bonuses: { weaponAttack: 5, weaponHit: 1 } },
  'wolf-fang': { name: '灰狼牙刃', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 4, price: 150, minLevel: 10, bonuses: { weaponAttack: 9, weaponHit: 5 } },
  'cinder-blade': { name: '餘燼長劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 260, minLevel: 15, bonuses: { weaponAttack: 10, weaponHit: 3 } },
  'magma-axe': { name: '熔岩戰斧', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 9, price: 420, minLevel: 15, bonuses: { weaponAttack: 15, weaponHit: 2 } },
  'slag-maul': { name: '熔渣巨錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 14, price: 900, minLevel: 15, bonuses: { weaponAttack: 21, weaponHit: 2 } },
  'ash-bow': { name: '灰燼短弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'common', weight: 3, price: 120, bonuses: { weaponAttack: 4, weaponHit: 3 } },
  'ember-staff': { name: '餘燼法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'uncommon', weight: 4, price: 140, bonuses: { weaponAttack: 1, magicDamage: 3, mpRegen: 1 } },
  'twin-daggers': { name: '煙燼雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'uncommon', weight: 3, price: 150, bonuses: { weaponAttack: 3, weaponHit: 4, attackSpeed: 10 } },
  'moth-bow': { name: '蛾翅弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 3, price: 70, minLevel: 4, bonuses: { weaponAttack: 5, weaponHit: 4 } },
  'cinder-twig': { name: '焦枝法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 3, price: 80, minLevel: 4, bonuses: { weaponAttack: 1, magicDamage: 4, mpRegen: 1 } },
  'moth-knives': { name: '蛾翼雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 3, price: 75, minLevel: 4, bonuses: { weaponAttack: 4, weaponHit: 5, attackSpeed: 10 } },
  'fang-bow': { name: '狼牙弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 4, price: 130, minLevel: 8, bonuses: { weaponAttack: 8, weaponHit: 5 } },
  'wolf-bone-staff': { name: '狼骨法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 4, price: 150, minLevel: 8, bonuses: { weaponAttack: 2, magicDamage: 7, mpRegen: 2 } },
  'fang-knives': { name: '狼牙雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 3, price: 140, minLevel: 8, bonuses: { weaponAttack: 7, weaponHit: 5, attackSpeed: 15 } },
  'slag-bow': { name: '熔渣長弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 300, minLevel: 14, bonuses: { weaponAttack: 13, weaponHit: 6 } },
  'ember-scepter': { name: '熔岩權杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 350, minLevel: 14, bonuses: { weaponAttack: 3, magicDamage: 11, mpRegen: 3 } },
  'slag-knives': { name: '熔渣雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 320, minLevel: 14, bonuses: { weaponAttack: 11, weaponHit: 6, attackSpeed: 20 } },
  // 練功區的目標裝備：各區專屬的稀有裝備由一般怪掉、史詩由首領掉，涵蓋六種武器類型與必要欄位（見 src/data/zones.ts 與 src/core/target-gear.ts），最低等級落在該區的等級段內。
  'shell-greatsword': { name: '甲殼巨劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 8, price: 130, minLevel: 5, bonuses: { weaponAttack: 9, weaponHit: 1 } },
  'carapace-mace': { name: '殼甲鈍錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 7, price: 100, minLevel: 5, bonuses: { weaponAttack: 7 } },
  'brood-maul': { name: '巢母重錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 12, price: 500, minLevel: 5, bonuses: { weaponAttack: 10, weaponHit: 2 } },
  'tusk-greatsword': { name: '獠牙大劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 10, price: 300, minLevel: 10, bonuses: { weaponAttack: 13, weaponHit: 2 } },
  'boar-hammer': { name: '野豬重槌', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 10, price: 260, minLevel: 10, bonuses: { weaponAttack: 12 } },
  'packlord-maul': { name: '狼王重槌', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 13, price: 800, minLevel: 10, bonuses: { weaponAttack: 15, weaponHit: 3 } },
  'magma-mace': { name: '熔岩戰錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 12, price: 520, minLevel: 15, bonuses: { weaponAttack: 13, weaponHit: 1 } },
  'beetle-mail': { name: '甲蟲殼鎧', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 6, price: 80, minLevel: 5, bonuses: { defense: 5 } },
  'beetle-plate': { name: '蟲甲重鎧', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 14, price: 110, minLevel: 5, bonuses: { defense: 7 } },
  'brood-carapace': { name: '巢母甲冑', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 16, price: 450, minLevel: 5, bonuses: { defense: 9, dodge: 1 } },
  'moth-hood': { name: '蛾絨兜帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 70, minLevel: 4, bonuses: { defense: 3 } },
  'moth-silk-gloves': { name: '蛾絲手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 65, minLevel: 4, bonuses: { defense: 3 } },
  'moth-slippers': { name: '蛾翼軟靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 75, minLevel: 4, bonuses: { defense: 4, moveSpeed: 10 } },
  'tusk-plate': { name: '獠牙重鎧', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 16, price: 380, minLevel: 10, bonuses: { defense: 11, dodge: 1 } },
  'packlord-plate': { name: '狼王板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 18, price: 800, minLevel: 10, bonuses: { defense: 13, dodge: 2 } },
  'wolf-hood': { name: '狼皮頭罩', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 150, minLevel: 8, bonuses: { defense: 5 } },
  'wolf-gloves': { name: '狼皮護手', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 140, minLevel: 8, bonuses: { defense: 4, meleeHit: 1 } },
  'wolf-boots': { name: '狼皮長靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 160, minLevel: 8, bonuses: { defense: 6, moveSpeed: 15 } },
  'slag-hauberk': { name: '熔渣環鎧', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 12, price: 420, minLevel: 14, bonuses: { defense: 12, dodge: 1 } },
  'ember-hood': { name: '熔煙兜帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 300, minLevel: 13, bonuses: { defense: 7, magicResist: 1 } },
  'ember-gloves': { name: '熔煙手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 280, minLevel: 13, bonuses: { defense: 6, meleeHit: 2 } },
  'ember-boots': { name: '熔煙長靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 310, minLevel: 13, bonuses: { defense: 8, moveSpeed: 20 } },
  'leather-vest': { name: '皮背心', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'common', weight: 5, price: 12, bonuses: { defense: 2 } },
  'carapace-vest': { name: '甲殼護胸', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 6, price: 60, minLevel: 5, bonuses: { defense: 4 } },
  'scale-armor': { name: '鱗片護甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 8, price: 100, minLevel: 10, bonuses: { defense: 6 } },
  'charred-hide': { name: '焦炭獸皮甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 7, price: 200, minLevel: 10, bonuses: { defense: 9, dodge: 1 } },
  'slag-mail': { name: '熔渣鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 14, price: 360, minLevel: 14, bonuses: { defense: 12, dodge: 1 } },
  'ember-plate': { name: '煉火板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 16, price: 700, minLevel: 15, bonuses: { defense: 16, dodge: 2 } },
  'ash-weave-robe': { name: '灰織法袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 120, minLevel: 10, bonuses: { defense: 6, magicResist: 1, mpRegen: 1 } },
  'ember-silk-robe': { name: '熔煙絲袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 260, minLevel: 14, bonuses: { defense: 9, magicResist: 3, mpRegen: 2 } },
  // 其餘欄位（副手、披風、項鍊、戒指）與商店賣的入門款、中段款：不進掉寶表。
  'wooden-buckler': { name: '木製圓盾', kind: 'armor', slot: 'offhand', armorMaterial: 'light', rarity: 'common', weight: 3, price: 40, bonuses: { defense: 1, dodge: 1 } },
  'iron-kite-shield': { name: '鐵鑄鳶盾', kind: 'armor', slot: 'offhand', armorMaterial: 'heavy', rarity: 'uncommon', weight: 8, price: 160, bonuses: { defense: 3 } },
  'leather-cap': { name: '皮帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'common', weight: 1, price: 30, bonuses: { defense: 1 } },
  'iron-helm': { name: '鐵頂盔', kind: 'armor', slot: 'head', armorMaterial: 'medium', rarity: 'uncommon', weight: 4, price: 110, bonuses: { defense: 2 } },
  'cloth-gloves': { name: '布手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'common', weight: 1, price: 25, bonuses: { defense: 1 } },
  'chain-gauntlets': { name: '鎖環護手', kind: 'armor', slot: 'hands', armorMaterial: 'medium', rarity: 'uncommon', weight: 3, price: 100, bonuses: { defense: 2, meleeHit: 1 } },
  'leather-boots': { name: '皮靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'common', weight: 2, price: 60, bonuses: { defense: 1, moveSpeed: 10 } },
  'iron-greaves': { name: '鐵脛甲', kind: 'armor', slot: 'feet', armorMaterial: 'heavy', rarity: 'uncommon', weight: 6, price: 130, bonuses: { defense: 3 } },
  'ash-cloak': { name: '灰燼披風', kind: 'armor', slot: 'cloak', armorMaterial: 'light', rarity: 'common', weight: 2, price: 60, bonuses: { defense: 1, dodge: 1 } },
  'ember-mantle': { name: '餘燼斗篷', kind: 'armor', slot: 'cloak', armorMaterial: 'medium', rarity: 'uncommon', weight: 3, price: 140, bonuses: { defense: 1, magicResist: 2 } },
  'bone-charm': { name: '骨雕護符', kind: 'armor', slot: 'necklace', rarity: 'common', weight: 1, price: 80, bonuses: { hpRegen: 1 } },
  'ember-pendant': { name: '餘燼墜飾', kind: 'armor', slot: 'necklace', rarity: 'uncommon', weight: 1, price: 170, bonuses: { magicResist: 2, mpRegen: 1 } },
  'copper-ring': { name: '銅戒指', kind: 'armor', slot: 'ring', rarity: 'common', weight: 1, price: 50, bonuses: { dodge: 1, meleeHit: 1 } },
  'ash-signet': { name: '灰燼印戒', kind: 'armor', slot: 'ring', rarity: 'uncommon', weight: 1, price: 200, bonuses: { defense: 1, damageReduction: 1 } },
  // 箭矢三層：普通箭商店賣、強化箭野外深處怪物掉、特殊箭地城怪物掉並附帶減速。
  'ash-arrow': { name: '灰燼箭', kind: 'ammo', rarity: 'common', weight: 0.1, price: 2, ammo: { category: 'arrow', damage: 0, stackLimit: 500 } },
  'hardened-arrow': { name: '硬化箭', kind: 'ammo', rarity: 'uncommon', weight: 0.1, price: 6, ammo: { category: 'arrow', damage: 2, stackLimit: 500 } },
  'clinging-arrow': { name: '纏灰箭', kind: 'ammo', rarity: 'uncommon', weight: 0.1, price: 14, ammo: { category: 'arrow', damage: 4, stackLimit: 500, onHit: { status: 'slow', chance: 0.25, durationMs: 3000, strength: 30 } } },
  'hearth-cake': { name: '爐邊麵餅', kind: 'consumable', rarity: 'common', weight: 1, price: 6, use: { kind: 'eat', satiety: 300 } },
  'smoked-jerky': { name: '煙燻肉乾', kind: 'consumable', rarity: 'common', weight: 1, price: 14, use: { kind: 'eat', satiety: 600 } },
  'game-meat': { name: '野味肉塊', kind: 'consumable', rarity: 'common', weight: 1, price: 5, use: { kind: 'eat', satiety: 250 } },
  'hp-potion': { name: 'HP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', hp: 50 } },
  'greater-hp-potion': { name: '強效 HP 藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 90, use: { kind: 'restore', hp: 150 } },
  'mp-potion': { name: 'MP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', mp: 25 } },
  'greater-mp-potion': { name: '強效 MP 藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 90, use: { kind: 'restore', mp: 80 } },
  'return-scroll': { name: '回城卷軸', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'return-to-town' } },
  // 屬性重置道具只有商人賣（價格隨最高等級上升，見城鎮商人的價目）；餘燼精華只由地城怪物掉落。
  'attribute-reset': { name: '屬性重置道具', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'reset-attributes' } },
  'ember-essence': { name: '餘燼精華', kind: 'consumable', rarity: 'rare', weight: 1, price: 500, minLevel: 30, use: { kind: 'grant-points' } },
  // 強化卷軸：普通卷軸商人賣、第二區起的怪物掉；熾燃卷軸只從第二區起的怪物掉。
  'weapon-enhance-scroll': { name: '武器強化卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 150, use: { kind: 'enhance', enhanceClass: 'weapon' } },
  'armor-enhance-scroll': { name: '防具強化卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 100, use: { kind: 'enhance', enhanceClass: 'armor' } },
  'blaze-weapon-scroll': { name: '熾燃武器卷軸', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 400, use: { kind: 'enhance', enhanceClass: 'weapon', blaze: true } },
  'blaze-armor-scroll': { name: '熾燃防具卷軸', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 300, use: { kind: 'enhance', enhanceClass: 'armor', blaze: true } },
  // 技能書與技能一對一，用掉就永久學會；各職業的最低學習等級寫在職業資料的技能清單。
  'book-battle-fervor': { name: '技能書：戰意燃燒', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'learn-skill', skillId: 'battle-fervor' } },
  'book-ember-sight': { name: '技能書：燼目', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'learn-skill', skillId: 'ember-sight' } },
  'book-ash-stride': { name: '技能書：燼步', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'ash-stride' } },
  'book-fireball': { name: '技能書：火球', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 140, use: { kind: 'learn-skill', skillId: 'fireball' } },
  'book-lull': { name: '技能書：睡眠', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 160, use: { kind: 'learn-skill', skillId: 'lull' } },
  'book-envenom': { name: '技能書：附毒', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'learn-skill', skillId: 'envenom' } },
  'book-shadow-step': { name: '技能書：迅影', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'shadow-step' } },
  'book-hearth-quake': { name: '技能書：爐震', kind: 'consumable', rarity: 'rare', weight: 1, price: 240, use: { kind: 'learn-skill', skillId: 'hearth-quake' } },
  'book-hearth-wall': { name: '技能書：爐壁', kind: 'consumable', rarity: 'rare', weight: 1, price: 320, use: { kind: 'learn-skill', skillId: 'hearth-wall' } },
  'book-undying-ember': { name: '技能書：殘燼不熄', kind: 'consumable', rarity: 'rare', weight: 1, price: 360, use: { kind: 'learn-skill', skillId: 'undying-ember' } },
  'book-multishot': { name: '技能書：多重射擊', kind: 'consumable', rarity: 'rare', weight: 1, price: 200, use: { kind: 'learn-skill', skillId: 'multishot' } },
  'book-pierce-shot': { name: '技能書：穿透射擊', kind: 'consumable', rarity: 'rare', weight: 1, price: 260, use: { kind: 'learn-skill', skillId: 'pierce-shot' } },
  'book-blood-for-mana': { name: '技能書：以血換魔', kind: 'consumable', rarity: 'rare', weight: 1, price: 300, use: { kind: 'learn-skill', skillId: 'blood-for-mana' } },
  'book-frostbind': { name: '技能書：冰封', kind: 'consumable', rarity: 'rare', weight: 1, price: 190, use: { kind: 'learn-skill', skillId: 'frostbind' } },
  'book-ward-of-ash': { name: '技能書：魔抗屏障', kind: 'consumable', rarity: 'rare', weight: 1, price: 230, use: { kind: 'learn-skill', skillId: 'ward-of-ash' } },
  'book-hush': { name: '技能書：沉默', kind: 'consumable', rarity: 'rare', weight: 1, price: 260, use: { kind: 'learn-skill', skillId: 'hush' } },
  'book-smoke-shroud': { name: '技能書：隱身術', kind: 'consumable', rarity: 'rare', weight: 1, price: 300, use: { kind: 'learn-skill', skillId: 'smoke-shroud' } },
  'book-firestorm': { name: '技能書：烈焰風暴', kind: 'consumable', rarity: 'rare', weight: 1, price: 360, use: { kind: 'learn-skill', skillId: 'firestorm' } },
  'book-ember-surge': { name: '技能書：燼血激發', kind: 'consumable', rarity: 'rare', weight: 1, price: 200, use: { kind: 'learn-skill', skillId: 'ember-surge' } },
  'book-twin-fang': { name: '技能書：雙持', kind: 'consumable', rarity: 'rare', weight: 1, price: 240, use: { kind: 'learn-skill', skillId: 'twin-fang' } },
  'book-desperation': { name: '技能書：亡命', kind: 'consumable', rarity: 'rare', weight: 1, price: 280, use: { kind: 'learn-skill', skillId: 'desperation' } },
  'book-riposte-stance': { name: '技能書：回燼反擊', kind: 'consumable', rarity: 'rare', weight: 1, price: 700, interimDrop: true, use: { kind: 'learn-skill', skillId: 'riposte-stance' } },
  'book-arrow-rain': { name: '技能書：箭雨', kind: 'consumable', rarity: 'rare', weight: 1, price: 600, interimDrop: true, use: { kind: 'learn-skill', skillId: 'arrow-rain' } },
  'book-ember-fall': { name: '技能書：焚燼天降', kind: 'consumable', rarity: 'rare', weight: 1, price: 800, interimDrop: true, use: { kind: 'learn-skill', skillId: 'ember-fall' } },
  // 限時傳送道具：新角色起始配備送一個，免費、不限次數、不必靠近傳送師；綁定，期限 6 遊戲小時。
  'ember-waymark': { name: '引路燼符', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 100, bound: true, timed: { durationMs: teleportRules.charmDurationMs }, use: { kind: 'open-teleport' } },
  'book-blood-strike': { name: '技能書：耗血重擊', kind: 'consumable', rarity: 'rare', weight: 1, price: 450, interimDrop: true, use: { kind: 'learn-skill', skillId: 'blood-strike' } },
}
