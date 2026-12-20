import { smithGear } from './smith-gear'
import { portItems } from './port-items'
import { coastGear } from './coast-gear'
import type { BuffEffect } from './skills'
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
  'healBonus',
] as const
export type BonusKey = (typeof bonusKeys)[number]
export type StatBonuses = Readonly<Partial<Record<BonusKey, number>>>

/**
 * 消耗品的效果：回復 HP／MP（不超過上限）、立刻傳回城鎮、重置屬性（開配點畫面，確認後才消耗）、
 * 增加屬性點（餘燼精華：受每個角色的使用上限約束，見 growthRules.essenceLimit）、
 * 強化裝備（強化卷軸：沒有直接的效果，要用 enhance 指令指定目標；blaze 是熾燃卷軸，成功時一次加 1 到 3 階），
 * 學會一個技能（技能書：職業、最低學習等級與是否已學過的檢查見 src/core/learning.ts），
 * 進入一個形態（變身卷軸：要帶形態 id，見 GLOSSARY「變身卷軸」），
 * 或開啟傳送清單（限時傳送道具：不消耗、不改狀態，只通知畫面開視窗，真正的傳送是指令 `teleport`）。
 */
export type ItemUse =
  | BuffEffect
  | { readonly kind: 'restore'; readonly hp?: number; readonly mp?: number }
  | { readonly kind: 'return-to-settlement' }
  /** 食物：補回固定的飽食度（補到上限為止；已滿不能吃）。 */
  | { readonly kind: 'eat'; readonly satiety: number }
  | { readonly kind: 'reset-attributes' }
  | { readonly kind: 'grant-points' }
  | { readonly kind: 'enhance'; readonly enhanceClass: EnhanceClass; readonly blaze?: true }
  | { readonly kind: 'learn-skill'; readonly skillId: string }
  | { readonly kind: 'open-teleport' }
  /** 變身卷軸：使用時要帶形態 id，只能選變身階不高於 tier、角色等級達標的形態（見 src/core/forms.ts）；持續 durationMs（不隨倍率縮放）。 */
  | { readonly kind: 'transform'; readonly tier: number; readonly durationMs: number }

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
  /** 專屬職業；有填就只有清單內的職業能穿戴或使用。 */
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

export const hearthRingHint = '全職業可戴，滿載也免費。R 回城記點，再按 R 返回獵場。'

const buffSupplies: Items = {
  'green-potion': { name: '綠色藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'buff', group: 'haste', durationMs: 300_000, bonuses: { attackSpeed: 25, moveSpeed: 25 } } },
  'greater-green-potion': { name: '強效綠色藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 160, use: { kind: 'buff', group: 'haste', durationMs: 900_000, bonuses: { attackSpeed: 25, moveSpeed: 25 } } },
  'courage-potion': { name: '勇氣藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 60, classRestriction: ['warden'], use: { kind: 'buff', group: 'class-haste', durationMs: 300_000, bonuses: { attackSpeed: 25, moveSpeed: 25 } } },
  'blue-potion': { name: '藍色藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'buff', group: 'focus', durationMs: 300_000, bonuses: { mpRegen: 3 } } },
  'wisdom-potion': { name: '智慧藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'buff', group: 'wisdom', durationMs: 300_000, bonuses: { magicDamage: 5 } } },
  'iron-tonic': { name: '鐵皮藥劑', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'buff', group: 'skin', durationMs: 300_000, bonuses: { defense: 5 } } },
  'hawkeye-tonic': { name: '鷹眼藥劑', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'buff', group: 'sight', durationMs: 300_000, bonuses: { meleeHit: 6, rangedHit: 6 } } },
  'might-tonic': { name: '巨力藥劑', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'buff', group: 'might', durationMs: 300_000, attributes: { str: 3 } } },
  'agility-tonic': { name: '靈巧藥劑', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'buff', group: 'agility', durationMs: 300_000, attributes: { dex: 3 } } },
  'wind-wafer': { name: '風葉餅乾', kind: 'consumable', rarity: 'common', weight: 1, price: 60, classRestriction: ['ashhunter'], use: { kind: 'buff', group: 'class-haste', durationMs: 300_000, bonuses: { attackSpeed: 20, moveSpeed: 20, rangedHit: 4 } } },
  'shadow-dew': { name: '影露', kind: 'consumable', rarity: 'common', weight: 1, price: 60, classRestriction: ['smokewalker'], use: { kind: 'buff', group: 'class-haste', durationMs: 300_000, bonuses: { attackSpeed: 20, moveSpeed: 20, dodge: 3 } } },
  'ember-wine': { name: '赤焰酒', kind: 'consumable', rarity: 'common', weight: 1, price: 60, classRestriction: ['bladedancer'], use: { kind: 'buff', group: 'class-haste', durationMs: 300_000, bonuses: { attackSpeed: 20, moveSpeed: 20, meleeHit: 4 } } },
  'star-nectar': { name: '星露蜜', kind: 'consumable', rarity: 'common', weight: 1, price: 60, classRestriction: ['flamespeaker'], use: { kind: 'buff', group: 'class-haste', durationMs: 300_000, bonuses: { attackSpeed: 20, moveSpeed: 20, magicDamage: 3 } } },
  'lamp-oil': { name: '聖燈香膏', kind: 'consumable', rarity: 'common', weight: 1, price: 60, classRestriction: ['lampbearer'], use: { kind: 'buff', group: 'class-haste', durationMs: 300_000, bonuses: { attackSpeed: 20, moveSpeed: 20, healBonus: 3 } } },
  'book-swift-wind': { name: '技能書：疾行術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'swift-wind' } },
  'book-giant-strength': { name: '技能書：巨力術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'giant-strength' } },
  'book-cats-grace': { name: '技能書：靈巧術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'cats-grace' } },
  'book-stone-skin': { name: '技能書：岩膚術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'stone-skin' } },
  'book-blade-blessing': { name: '技能書：祝刃術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'blade-blessing' } },
  'book-clear-mind': { name: '技能書：凝神術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'clear-mind' } },
  'book-life-bloom': { name: '技能書：回春術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'life-bloom' } },
  'book-arcane-fire': { name: '技能書：熾魂術', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'arcane-fire' } },
}

export const buffStock = Object.entries(buffSupplies).map(([itemId, { price }]) => ({ itemId, price }))

/**
 * 固定道具（無隨機詞綴）；鍵是掉寶表與存檔引用的 id。
 * 裝備依來源排成一條成長線：商店賣的是中段貨，各練功區有自己獨有的目標裝備（見 src/data/zones.ts）。
 */
export const items: Items = {
  // 雜物：只拿來賣錢，價格隨怪物深度遞增。
  'ash-shell': { name: '灰燼甲殼', kind: 'misc', rarity: 'common', weight: 0.5, price: 2 },
  'moth-dust': { name: '飛蛾鱗粉', kind: 'misc', rarity: 'common', weight: 0.2, price: 4 },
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
  'ash-whirlblade': { name: '灰燼迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'uncommon', weight: 3, price: 150, bonuses: { weaponAttack: 3, weaponHit: 4 } },
  'moth-bow': { name: '蛾翅弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 3, price: 70, minLevel: 4, bonuses: { weaponAttack: 5, weaponHit: 4 } },
  'cinder-twig': { name: '焦枝法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 3, price: 80, minLevel: 4, bonuses: { weaponAttack: 1, magicDamage: 4, mpRegen: 1 } },
  'moth-knives': { name: '蛾翼雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 3, price: 75, minLevel: 4, bonuses: { weaponAttack: 4, weaponHit: 5, attackSpeed: 10 } },
  'moth-whirl': { name: '蛾翼迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 3, price: 75, minLevel: 4, bonuses: { weaponAttack: 4, weaponHit: 5 } },
  'fang-bow': { name: '狼牙弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 4, price: 130, minLevel: 8, intervalMs: 1050, bonuses: { weaponAttack: 6, weaponHit: 4 } },
  'wolf-bone-staff': { name: '狼骨法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 4, price: 150, minLevel: 8, bonuses: { weaponAttack: 2, magicDamage: 6, mpRegen: 2 } },
  'fang-knives': { name: '狼牙雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 3, price: 140, minLevel: 8, bonuses: { weaponAttack: 6, weaponHit: 5, attackSpeed: 15 } },
  'fang-whirl': { name: '狼牙迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 3, price: 140, minLevel: 8, bonuses: { weaponAttack: 7, weaponHit: 5 } },
  'slag-bow': { name: '熔渣長弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 300, minLevel: 14, bonuses: { weaponAttack: 11, weaponHit: 6 } },
  'ember-scepter': { name: '熔岩權杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 350, minLevel: 14, bonuses: { weaponAttack: 3, magicDamage: 11, mpRegen: 3 } },
  'slag-knives': { name: '熔渣雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 320, minLevel: 14, bonuses: { weaponAttack: 10, weaponHit: 6, attackSpeed: 15 } },
  'slag-whirl': { name: '熔渣迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 4, price: 320, minLevel: 14, bonuses: { weaponAttack: 10, weaponHit: 6 } },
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
  'hearth-ring': { name: '歸途戒指', kind: 'armor', slot: 'ring', rarity: 'uncommon', weight: 0.5, price: 100 },
  'ash-signet': { name: '灰燼印戒', kind: 'armor', slot: 'ring', rarity: 'uncommon', weight: 1, price: 200, bonuses: { defense: 1, damageReduction: 1 } },
  // 箭矢三層：普通箭商店賣、強化箭野外深處怪物掉、特殊箭地城怪物掉並附帶減速。
  'ash-arrow': { name: '灰燼箭', kind: 'ammo', rarity: 'common', weight: 0.1, price: 2, ammo: { category: 'arrow', damage: 0, stackLimit: 500 } },
  'hardened-arrow': { name: '硬化箭', kind: 'ammo', rarity: 'uncommon', weight: 0.1, price: 6, ammo: { category: 'arrow', damage: 2, stackLimit: 500 } },
  'clinging-arrow': { name: '纏灰箭', kind: 'ammo', rarity: 'uncommon', weight: 0.1, price: 14, ammo: { category: 'arrow', damage: 4, stackLimit: 500, onHit: { status: 'slow', chance: 0.25, durationMs: 3000, strength: 30 } } },
  'hearth-cake': { name: '爐邊麵餅', kind: 'consumable', rarity: 'common', weight: 1, price: 6, use: { kind: 'eat', satiety: 300 } },
  'smoked-jerky': { name: '煙燻肉乾', kind: 'consumable', rarity: 'common', weight: 1, price: 14, use: { kind: 'eat', satiety: 600 } },
  'game-meat': { name: '野味肉塊', kind: 'consumable', rarity: 'common', weight: 1, price: 5, use: { kind: 'eat', satiety: 250 } },
  ...buffSupplies,
  'hp-potion': { name: 'HP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', hp: 50 } },
  'greater-hp-potion': { name: '強效 HP 藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 90, use: { kind: 'restore', hp: 150 } },
  'mp-potion': { name: 'MP 藥水', kind: 'consumable', rarity: 'common', weight: 1, price: 30, use: { kind: 'restore', mp: 25 } },
  'greater-mp-potion': { name: '強效 MP 藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 90, use: { kind: 'restore', mp: 80 } },
  'return-scroll': { name: '回城卷軸', kind: 'consumable', rarity: 'common', weight: 1, price: 60, use: { kind: 'return-to-settlement' } },
  // 屬性重置道具只有商人賣（價格隨最高等級上升，見城鎮商人的價目）；餘燼精華只由地城怪物掉落。
  'attribute-reset': { name: '屬性重置道具', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'reset-attributes' } },
  'ember-essence': { name: '餘燼精華', kind: 'consumable', rarity: 'rare', weight: 1, price: 500, minLevel: 30, use: { kind: 'grant-points' } },
  // 強化卷軸：普通卷軸商人賣、第二區起的怪物掉；熾燃卷軸只從第二區起的怪物掉。
  'weapon-enhance-scroll': { name: '武器強化卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 150, use: { kind: 'enhance', enhanceClass: 'weapon' } },
  'armor-enhance-scroll': { name: '防具強化卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 100, use: { kind: 'enhance', enhanceClass: 'armor' } },
  'blaze-weapon-scroll': { name: '熾燃武器卷軸', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 400, use: { kind: 'enhance', enhanceClass: 'weapon', blaze: true } },
  'blaze-armor-scroll': { name: '熾燃防具卷軸', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 300, use: { kind: 'enhance', enhanceClass: 'armor', blaze: true } },
  // 變身卷軸（階 1 商店賣、階 2 與 3 由對應練功區的怪物掉、階 4 由最後一區的首領掉）：每張持續 10 分鐘遊戲時間，可選形態見 src/data/forms.ts。
  'transform-scroll-1': { name: '一階變身卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 150, use: { kind: 'transform', tier: 1, durationMs: 600_000 } },
  'transform-scroll-2': { name: '二階變身卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 300, use: { kind: 'transform', tier: 2, durationMs: 600_000 } },
  'transform-scroll-3': { name: '三階變身卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 600, use: { kind: 'transform', tier: 3, durationMs: 600_000 } },
  'transform-scroll-4': { name: '四階變身卷軸', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 1200, use: { kind: 'transform', tier: 4, durationMs: 600_000 } },
  // 技能書與技能一對一，用掉就永久學會；各職業的最低學習等級寫在職業資料的技能清單。
  'book-battle-fervor': { name: '技能書：戰意燃燒', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'learn-skill', skillId: 'battle-fervor' } },
  'book-draw-flame': { name: '技能書：引火', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 160, use: { kind: 'learn-skill', skillId: 'draw-flame' } },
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
  'book-triple-edge': { name: '技能書：三連刃', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'triple-edge' } },
  'book-phantom-step': { name: '技能書：步影', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 160, use: { kind: 'learn-skill', skillId: 'phantom-step' } },
  'book-opening': { name: '技能書：破綻', kind: 'consumable', rarity: 'rare', weight: 1, price: 300, use: { kind: 'learn-skill', skillId: 'opening' } },
  'book-dance-flow': { name: '技能書：連舞', kind: 'consumable', rarity: 'rare', weight: 1, price: 320, use: { kind: 'learn-skill', skillId: 'dance-flow' } },
  'book-blade-frenzy': { name: '技能書：刃舞狂熱', kind: 'consumable', rarity: 'rare', weight: 1, price: 360, use: { kind: 'learn-skill', skillId: 'blade-frenzy' } },
  'book-ember-dance-awakening': { name: '技能書：舞燼覺醒', kind: 'consumable', rarity: 'rare', weight: 1, price: 800, use: { kind: 'learn-skill', skillId: 'ember-dance-awakening' } },
  'book-finale': { name: '技能書：終幕舞', kind: 'consumable', rarity: 'rare', weight: 1, price: 900, use: { kind: 'learn-skill', skillId: 'finale' } },
  'book-riposte-stance': { name: '技能書：回燼反擊', kind: 'consumable', rarity: 'rare', weight: 1, price: 700, use: { kind: 'learn-skill', skillId: 'riposte-stance' } },
  'book-arrow-rain': { name: '技能書：箭雨', kind: 'consumable', rarity: 'rare', weight: 1, price: 600, use: { kind: 'learn-skill', skillId: 'arrow-rain' } },
  'book-ember-fall': { name: '技能書：焚燼天降', kind: 'consumable', rarity: 'rare', weight: 1, price: 800, use: { kind: 'learn-skill', skillId: 'ember-fall' } },
  // 限時傳送道具：新角色起始配備送一個，免費、不限次數、不必靠近傳送師；綁定，期限 6 遊戲小時。
  'ember-waymark': { name: '引路燼符', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 100, bound: true, timed: { durationMs: teleportRules.charmDurationMs }, use: { kind: 'open-teleport' } },
  'book-blood-strike': { name: '技能書：耗血重擊', kind: 'consumable', rarity: 'rare', weight: 1, price: 450, use: { kind: 'learn-skill', skillId: 'blood-strike' } },
  // 第二據點餘燼渡一帶（第四區鏽蝕荒原、第五區熄火礦坑）的雜物、任務道具與更高階的回復藥水。
  'rust-scale': { name: '鏽鱗', kind: 'misc', rarity: 'common', weight: 1, price: 120 },
  'ruin-core': { name: '廢墟核心', kind: 'misc', rarity: 'common', weight: 1, price: 260 },
  'cinder-grit': { name: '煤燼砂粒', kind: 'misc', rarity: 'common', weight: 1, price: 330 },
  'vein-crystal': { name: '礦脈晶', kind: 'misc', rarity: 'common', weight: 1, price: 700 },
  'rust-claw-shard': { name: '鏽爪碎片', kind: 'misc', rarity: 'common', weight: 1, price: 80, quest: true },
  'superior-hp-potion': { name: '特效 HP 藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 220, use: { kind: 'restore', hp: 400 } },
  'superior-mp-potion': { name: '特效 MP 藥水', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 220, use: { kind: 'restore', mp: 200 } },
  // 第四區的目標裝備（見 src/data/zones.ts）：稀有由一般怪掉、史詩由首領掉，最低等級落在 15 到 21 級內。
  'rustfang-saber': { name: '鏽牙彎刀', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 560, minLevel: 20, bonuses: { weaponAttack: 14, weaponHit: 3 } },
  'corroded-claymore': { name: '蝕鏽巨劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 8, price: 900, minLevel: 21, bonuses: { weaponAttack: 21, weaponHit: 2 } },
  'ruin-flail': { name: '廢墟連枷', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 9, price: 800, minLevel: 21, bonuses: { weaponAttack: 19, weaponHit: 1 } },
  'soot-longbow': { name: '煙塵長弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 700, minLevel: 20, bonuses: { weaponAttack: 15, weaponHit: 6 } },
  'rustwood-staff': { name: '鏽木法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 760, minLevel: 20, bonuses: { weaponAttack: 3, magicDamage: 15, mpRegen: 3 } },
  'batwing-knives': { name: '蝠翼雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 720, minLevel: 20, intervalMs: 850, bonuses: { weaponAttack: 11, weaponHit: 6, attackSpeed: 2 } },
  'batwing-whirl': { name: '蝠翼迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 4, price: 720, minLevel: 20, bonuses: { weaponAttack: 12, weaponHit: 6 } },
  'crownlord-maul': { name: '蜥王重錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 10, price: 2000, minLevel: 21, bonuses: { weaponAttack: 26, weaponHit: 3 } },
  'soot-hood': { name: '煙塵兜帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 640, minLevel: 19, bonuses: { defense: 9, magicResist: 1 } },
  'soot-gloves': { name: '煙塵手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 600, minLevel: 19, bonuses: { defense: 8, meleeHit: 2 } },
  'soot-boots': { name: '煙塵長靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 650, minLevel: 19, bonuses: { defense: 10, moveSpeed: 20 } },
  'rust-silk-robe': { name: '鏽絲法袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 800, minLevel: 20, bonuses: { defense: 12, magicResist: 3, mpRegen: 2 } },
  'rust-scale-mail': { name: '鏽鱗鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 9, price: 900, minLevel: 20, bonuses: { defense: 16, dodge: 1 } },
  'ruin-plate': { name: '廢墟重鎧', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 13, price: 950, minLevel: 20, bonuses: { defense: 17, dodge: 1 } },
  'crownlord-plate': { name: '蜥王板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 14, price: 1800, minLevel: 21, bonuses: { defense: 20, dodge: 2 } },
  // 第五區的目標裝備：最低等級落在 21 到 27 級內。
  'cinder-saber': { name: '煤燼彎刀', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 1400, minLevel: 26, bonuses: { weaponAttack: 17, weaponHit: 3 } },
  'vein-greataxe': { name: '礦脈巨斧', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 8, price: 2000, minLevel: 27, bonuses: { weaponAttack: 22, weaponHit: 2 } },
  'rockbreaker': { name: '鑿岩重槌', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 9, price: 1900, minLevel: 27, bonuses: { weaponAttack: 20, weaponHit: 1 } },
  'lantern-longbow': { name: '礦燈長弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 1600, minLevel: 26, intervalMs: 1170, bonuses: { weaponAttack: 42, weaponHit: 7 } },
  'quench-staff': { name: '熄火法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 1700, minLevel: 26, bonuses: { weaponAttack: 4, magicDamage: 42, mpRegen: 4 } },
  'shard-knives': { name: '碎晶雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 1650, minLevel: 26, bonuses: { weaponAttack: 14, weaponHit: 7, attackSpeed: 5 } },
  'shard-whirl': { name: '碎晶迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 4, price: 1650, minLevel: 26, bonuses: { weaponAttack: 14, weaponHit: 7 } },
  'overseer-maul': { name: '監工鐵鎚', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 10, price: 4500, minLevel: 27, bonuses: { weaponAttack: 32, weaponHit: 4 } },
  'miner-hood': { name: '礦工兜帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 1500, minLevel: 24, bonuses: { defense: 12, magicResist: 1 } },
  'miner-gloves': { name: '礦工手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 1450, minLevel: 24, bonuses: { defense: 10, meleeHit: 3 } },
  'miner-boots': { name: '礦工長靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 1550, minLevel: 24, bonuses: { defense: 13, moveSpeed: 25 } },
  'slate-silk-robe': { name: '板岩絲袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 1800, minLevel: 26, bonuses: { defense: 16, magicResist: 4, mpRegen: 3 } },
  'slate-hauberk': { name: '板岩環鎧', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 9, price: 2000, minLevel: 26, bonuses: { defense: 21, dodge: 1 } },
  'slate-plate': { name: '板岩重鎧', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 13, price: 2100, minLevel: 26, bonuses: { defense: 22, dodge: 2 } },
  'overseer-plate': { name: '監工板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 14, price: 4200, minLevel: 27, bonuses: { defense: 25, dodge: 3 } },
  // 第二據點商人賣的入門裝備（不進掉寶表）：比第一據點的商店款強，弱於第四區的目標裝備。
  'steel-cutlass': { name: '精鋼彎刀', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'uncommon', weight: 5, price: 300, bonuses: { weaponAttack: 8, weaponHit: 2 } },
  'steel-greatsword': { name: '精鋼大劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'uncommon', weight: 8, price: 380, bonuses: { weaponAttack: 11, weaponHit: 1 } },
  'steel-mace': { name: '精鋼戰錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'uncommon', weight: 8, price: 340, bonuses: { weaponAttack: 10 } },
  'laminated-bow': { name: '疊片長弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'uncommon', weight: 4, price: 320, bonuses: { weaponAttack: 9, weaponHit: 4 } },
  'bronze-staff': { name: '青銅法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'uncommon', weight: 4, price: 300, bonuses: { weaponAttack: 1, magicDamage: 7, mpRegen: 2 } },
  'steel-daggers': { name: '精鋼雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'uncommon', weight: 3, price: 320, bonuses: { weaponAttack: 8, weaponHit: 4, attackSpeed: 10 } },
  'steel-whirlblade': { name: '精鋼迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'uncommon', weight: 3, price: 320, bonuses: { weaponAttack: 8, weaponHit: 4 } },
  'steel-helm': { name: '精鋼盔', kind: 'armor', slot: 'head', armorMaterial: 'medium', rarity: 'uncommon', weight: 4, price: 150, bonuses: { defense: 4 } },
  'steel-gauntlets': { name: '精鋼護手', kind: 'armor', slot: 'hands', armorMaterial: 'medium', rarity: 'uncommon', weight: 3, price: 140, bonuses: { defense: 3, meleeHit: 1 } },
  'steel-greaves': { name: '精鋼脛甲', kind: 'armor', slot: 'feet', armorMaterial: 'heavy', rarity: 'uncommon', weight: 6, price: 170, bonuses: { defense: 5 } },
  'quilted-vest': { name: '絮棉背心', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'uncommon', weight: 5, price: 150, bonuses: { defense: 5 } },
  'steel-hauberk': { name: '精鋼環鎧', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'uncommon', weight: 8, price: 260, bonuses: { defense: 8 } },
  'steel-plate': { name: '精鋼板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'uncommon', weight: 11, price: 340, bonuses: { defense: 10 } },
  // 等級任務的專屬裝備（見 src/data/quests.ts）：只由任務給，不進掉寶表與商店；強過節點之前商店賣的最強款。
  'warden-cleaver': { name: '爐衛斷鋒大劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 10, price: 700, minLevel: 15, classRestriction: ['warden'], bonuses: { weaponAttack: 16, weaponHit: 3 } },
  'ashhunter-longbow': { name: '獵燼者的灰羽弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 600, minLevel: 15, classRestriction: ['ashhunter'], bonuses: { weaponAttack: 15, weaponHit: 6 } },
  'flamespeaker-rod': { name: '焰語者的引燼杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 620, minLevel: 15, classRestriction: ['flamespeaker'], bonuses: { weaponAttack: 3, magicDamage: 12, mpRegen: 3 } },
  'smokewalker-knives': { name: '煙行者的燼影雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 600, minLevel: 15, classRestriction: ['smokewalker'], bonuses: { weaponAttack: 13, weaponHit: 6, attackSpeed: 22 } },
  'bladedancer-whirlblade': { name: '刃舞者的燼舞迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 3, price: 600, minLevel: 15, classRestriction: ['bladedancer'], bonuses: { weaponAttack: 14, weaponHit: 6 } },
  // 第三據點灰冠堡一帶（第六區灰沼）：堡壘商人賣的入門裝備、灰沼的雜物與目標裝備、各職業 27 級任務的專屬身體防具。
  'bastion-saber': { name: '堡壘彎刀', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'uncommon', weight: 5, price: 1500, bonuses: { weaponAttack: 12, weaponHit: 2 } },
  'bastion-greatsword': { name: '堡壘巨劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'uncommon', weight: 7, price: 1900, bonuses: { weaponAttack: 16, weaponHit: 2 } },
  'bastion-mace': { name: '堡壘鎚矛', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'uncommon', weight: 8, price: 1800, bonuses: { weaponAttack: 15, weaponHit: 1 } },
  'bastion-crossbow': { name: '堡壘輕弩', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'uncommon', weight: 4, price: 1700, bonuses: { weaponAttack: 15, weaponHit: 5 } },
  'bastion-staff': { name: '堡壘法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'uncommon', weight: 4, price: 1700, bonuses: { weaponAttack: 2, magicDamage: 11, mpRegen: 2 } },
  'bastion-daggers': { name: '堡壘雙匕', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'uncommon', weight: 3, price: 1600, bonuses: { weaponAttack: 12, weaponHit: 4, attackSpeed: 15 } },
  'bastion-whirlblade': { name: '堡壘迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'uncommon', weight: 3, price: 1600, bonuses: { weaponAttack: 12, weaponHit: 4 } },
  'bastion-helm': { name: '堡壘頭盔', kind: 'armor', slot: 'head', armorMaterial: 'medium', rarity: 'uncommon', weight: 3, price: 800, bonuses: { defense: 8 } },
  'bastion-vest': { name: '堡壘皮甲', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'uncommon', weight: 3, price: 900, bonuses: { defense: 10 } },
  'bastion-hauberk': { name: '堡壘鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'uncommon', weight: 8, price: 1300, bonuses: { defense: 13 } },
  'bastion-plate': { name: '堡壘板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'uncommon', weight: 11, price: 1600, bonuses: { defense: 16 } },
  'bogiron-falchion': { name: '沼鐵彎刃', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 2600, minLevel: 34, bonuses: { weaponAttack: 22, weaponHit: 3 } },
  'mire-greatsword': { name: '淤泥巨劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 8, price: 3600, minLevel: 34, bonuses: { weaponAttack: 30, weaponHit: 2 } },
  'bog-morningstar': { name: '沼骨釘錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 9, price: 3400, minLevel: 34, bonuses: { weaponAttack: 28, weaponHit: 1 } },
  'reed-shortbow': { name: '蘆葦短弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 3000, minLevel: 34, bonuses: { weaponAttack: 43, weaponHit: 7 } },
  'rotwood-staff': { name: '腐木法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 3100, minLevel: 33, bonuses: { weaponAttack: 5, magicDamage: 65, mpRegen: 5 } },
  'marsh-rapiers': { name: '沼影雙刺', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 3000, minLevel: 33, bonuses: { weaponAttack: 16, weaponHit: 7, attackSpeed: 6 } },
  'marsh-whirl': { name: '沼影迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 4, price: 3000, minLevel: 33, bonuses: { weaponAttack: 17, weaponHit: 7 } },
  'elder-toad-maul': { name: '蛙老重錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 10, price: 8000, minLevel: 34, bonuses: { weaponAttack: 40, weaponHit: 4 } },
  'mire-hood': { name: '淤泥兜帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 2800, minLevel: 31, bonuses: { defense: 15, magicResist: 1 } },
  'mire-gloves': { name: '淤泥手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 2700, minLevel: 31, bonuses: { defense: 12, meleeHit: 3 } },
  'mire-boots': { name: '淤泥長靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 2900, minLevel: 31, bonuses: { defense: 16, moveSpeed: 28 } },
  'bogsilk-robe': { name: '沼絲長袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 3300, minLevel: 33, bonuses: { defense: 20, magicResist: 4, mpRegen: 3 } },
  'bogscale-hauberk': { name: '沼鱗鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 9, price: 3600, minLevel: 33, bonuses: { defense: 26, dodge: 1 } },
  'bogbone-plate': { name: '沼骨板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 13, price: 3900, minLevel: 33, bonuses: { defense: 28, dodge: 2 } },
  'elder-toad-plate': { name: '長老蛙板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 14, price: 8000, minLevel: 34, bonuses: { defense: 33, dodge: 3 } },
  'marsh-hide': { name: '沼蛙皮', kind: 'misc', rarity: 'common', weight: 1, price: 900 },
  'rot-fiber': { name: '腐根纖維', kind: 'misc', rarity: 'common', weight: 1, price: 1000 },
  'bog-marrow': { name: '沼骨髓', kind: 'misc', rarity: 'common', weight: 1, price: 1500 },
  'warden-bastion-plate': { name: '爐衛壁壘甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 13, price: 5000, minLevel: 27, classRestriction: ['warden'], bonuses: { defense: 26, dodge: 2 } },
  'ashhunter-gale-hauberk': { name: '灰羽疾風鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 8, price: 4800, minLevel: 27, classRestriction: ['ashhunter'], bonuses: { defense: 24, dodge: 2 } },
  'flamespeaker-embersilk': { name: '焰語者的燼絲長袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 4800, minLevel: 27, classRestriction: ['flamespeaker'], bonuses: { defense: 21, magicResist: 4, mpRegen: 3 } },
  'smokewalker-duskvest': { name: '煙行者的暮影皮甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 7, price: 4800, minLevel: 27, classRestriction: ['smokewalker'], bonuses: { defense: 24, dodge: 3 } },
  'bladedancer-featherguard': { name: '刃舞者的舞燼輕甲', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 4800, minLevel: 27, classRestriction: ['bladedancer'], bonuses: { defense: 24, dodge: 4, attackSpeed: 6 } },
  // 第七區焦風峽谷：雜物與目標裝備、風鍛與史詩。
  'galeforged-scimitar': { name: '風鍛彎刀', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 5600, minLevel: 40, bonuses: { weaponAttack: 27, weaponHit: 3 } },
  'windcut-claymore': { name: '裂風巨劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 8, price: 7600, minLevel: 41, bonuses: { weaponAttack: 36, weaponHit: 2 } },
  'cliffbreaker': { name: '碎崖重錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 9, price: 7200, minLevel: 41, bonuses: { weaponAttack: 34, weaponHit: 1 } },
  'scorch-crossbow': { name: '焦風連弩', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 6400, minLevel: 41, bonuses: { weaponAttack: 49, weaponHit: 7 } },
  'windsinger-staff': { name: '嘯風法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 6600, minLevel: 40, bonuses: { weaponAttack: 5, magicDamage: 130, mpRegen: 5 } },
  'gale-rapiers': { name: '疾風雙刺', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 6400, minLevel: 40, bonuses: { weaponAttack: 19, weaponHit: 7, attackSpeed: 6 } },
  'gale-whirl': { name: '疾風迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 4, price: 6400, minLevel: 40, bonuses: { weaponAttack: 21, weaponHit: 7 } },
  'galelord-hammer': { name: '風主戰錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 10, price: 16000, minLevel: 41, bonuses: { weaponAttack: 48, weaponHit: 5 } },
  'canyon-hood': { name: '峽谷兜帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 6000, minLevel: 38, bonuses: { defense: 18, magicResist: 1 } },
  'canyon-gloves': { name: '峽谷手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 5800, minLevel: 38, bonuses: { defense: 14, meleeHit: 3 } },
  'canyon-boots': { name: '峽谷長靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 6100, minLevel: 38, bonuses: { defense: 19, moveSpeed: 30 } },
  'dustsilk-robe': { name: '塵絲長袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 6900, minLevel: 40, bonuses: { defense: 24, magicResist: 4, mpRegen: 3 } },
  'cliffscale-hauberk': { name: '崖鱗鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 9, price: 7400, minLevel: 40, bonuses: { defense: 31, dodge: 1 } },
  'windstone-plate': { name: '風蝕板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 13, price: 7800, minLevel: 40, bonuses: { defense: 34, dodge: 2 } },
  'galelord-plate': { name: '風主板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 14, price: 16000, minLevel: 41, bonuses: { defense: 38, dodge: 3 } },
  'galelord-mantle': { name: '風主羽氅', kind: 'armor', slot: 'cloak', armorMaterial: 'light', rarity: 'epic', weight: 2, price: 16000, minLevel: 41, bonuses: { defense: 5, magicResist: 4, hpMax: 35 } },
  'vulture-feather': { name: '禿鷲羽', kind: 'misc', rarity: 'common', weight: 1, price: 1800 },
  'scorch-horn': { name: '焦岩羊角', kind: 'misc', rarity: 'common', weight: 1, price: 2100 },
  'windstone-core': { name: '風蝕石核', kind: 'misc', rarity: 'common', weight: 1, price: 2800 },
  // 第八區熄燈聖殿：雜物、任務道具與目標裝備、聖殿史詩；各職業 41 級任務的專屬項鍊與披風。
  'dimlight-katana': { name: '熄燈長刃', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 11000, minLevel: 48, bonuses: { weaponAttack: 32, weaponHit: 3 } },
  'lamplord-greatsword': { name: '燈主巨劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'rare', weight: 8, price: 15000, minLevel: 49, bonuses: { weaponAttack: 42, weaponHit: 2 } },
  'snuffer-flail': { name: '滅燈連枷', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'rare', weight: 9, price: 14000, minLevel: 49, bonuses: { weaponAttack: 40, weaponHit: 1 } },
  'vigil-crossbow': { name: '守夜重弩', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 5, price: 12500, minLevel: 48, bonuses: { weaponAttack: 59, weaponHit: 8 } },
  'ashen-litany-staff': { name: '灰燼誦經杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 5, price: 13000, minLevel: 48, bonuses: { weaponAttack: 6, magicDamage: 152, mpRegen: 6 } },
  'wickblade-rapiers': { name: '燈芯雙刺', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 4, price: 12500, minLevel: 48, bonuses: { weaponAttack: 26, weaponHit: 8, attackSpeed: 6 } },
  'wickblade-whirl': { name: '燈芯迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 4, price: 12500, minLevel: 48, bonuses: { weaponAttack: 26, weaponHit: 8 } },
  'highpriest-mace': { name: '大祭司權錘', kind: 'weapon', slot: 'weapon', weaponType: 'blunt', rarity: 'epic', weight: 10, price: 32000, minLevel: 49, bonuses: { weaponAttack: 56, weaponHit: 6 } },
  'vigil-hood': { name: '守夜兜帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'rare', weight: 1, price: 11500, minLevel: 46, bonuses: { defense: 21, magicResist: 2 } },
  'vigil-gloves': { name: '守夜手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 11000, minLevel: 46, bonuses: { defense: 16, meleeHit: 4 } },
  'vigil-boots': { name: '守夜長靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 11800, minLevel: 46, bonuses: { defense: 22, moveSpeed: 32 } },
  'chapel-silk-robe': { name: '聖殿絲袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 13500, minLevel: 48, bonuses: { defense: 28, magicResist: 5, mpRegen: 4 } },
  'chapel-hauberk': { name: '聖殿鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 9, price: 14500, minLevel: 48, bonuses: { defense: 36, dodge: 2 } },
  'emberknight-plate': { name: '殘燼騎士甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 13, price: 15500, minLevel: 48, bonuses: { defense: 40, dodge: 2 } },
  'highpriest-plate': { name: '大祭司板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'epic', weight: 14, price: 32000, minLevel: 49, bonuses: { defense: 44, dodge: 4 } },
  'lamp-wick-ash': { name: '燈芯灰', kind: 'misc', rarity: 'common', weight: 1, price: 3200 },
  'sanctum-wax': { name: '聖殿燭蠟', kind: 'misc', rarity: 'common', weight: 1, price: 3600 },
  'cinder-heart': { name: '巨靈燼心', kind: 'misc', rarity: 'common', weight: 1, price: 5000 },
  'dead-wick': { name: '熄燈殘芯', kind: 'misc', rarity: 'common', weight: 1, price: 100, quest: true },
  'warden-oath-pendant': { name: '爐衛誓言墜', kind: 'armor', slot: 'necklace', rarity: 'rare', weight: 1, price: 9000, minLevel: 41, classRestriction: ['warden'], bonuses: { defense: 5, hpMax: 80 } },
  'flamespeaker-spark-pendant': { name: '焰語者的星火墜', kind: 'armor', slot: 'necklace', rarity: 'rare', weight: 1, price: 9000, minLevel: 41, classRestriction: ['flamespeaker'], bonuses: { defense: 4, mpMax: 80, magicDamage: 4 } },
  'ashhunter-wind-cloak': { name: '灰羽風行披風', kind: 'armor', slot: 'cloak', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 9000, minLevel: 41, classRestriction: ['ashhunter'], bonuses: { defense: 6, dodge: 4 } },
  'smokewalker-cinder-cloak': { name: '煙行者的燼影披風', kind: 'armor', slot: 'cloak', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 9000, minLevel: 41, classRestriction: ['smokewalker'], bonuses: { defense: 6, dodge: 5, moveSpeed: 10 } },
  'bladedancer-ember-cloak': { name: '刃舞者的燼舞披風', kind: 'armor', slot: 'cloak', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 9000, minLevel: 41, classRestriction: ['bladedancer'], bonuses: { defense: 6, dodge: 5, attackSpeed: 10 } },
  // 執燈者的燈杖（燈杖武器類型，帶回魔與治癒加成）：三家商店的入門款、各練功區的目標裝備與 15 級任務的專屬款。
  'ash-lampstaff': { name: '灰燼燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'uncommon', weight: 3, price: 150, bonuses: { weaponAttack: 2, mpRegen: 1, healBonus: 2 } },
  'steel-lampstaff': { name: '精鋼燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'uncommon', weight: 3, price: 320, bonuses: { weaponAttack: 5, mpRegen: 2, healBonus: 4 } },
  'bastion-lampstaff': { name: '堡壘燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'uncommon', weight: 3, price: 1600, bonuses: { weaponAttack: 8, mpRegen: 3, healBonus: 7 } },
  'moth-lampstaff': { name: '蛾翼燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 3, price: 75, minLevel: 4, bonuses: { weaponAttack: 3, mpRegen: 1, healBonus: 3 } },
  'fang-lampstaff': { name: '狼牙燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 3, price: 140, minLevel: 8, bonuses: { weaponAttack: 6, mpRegen: 2, healBonus: 4 } },
  'slag-lampstaff': { name: '熔渣燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 4, price: 320, minLevel: 13, bonuses: { weaponAttack: 7, mpRegen: 2, healBonus: 5 } },
  'batwing-lampstaff': { name: '蝠翼燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 4, price: 720, minLevel: 20, bonuses: { weaponAttack: 10, mpRegen: 3, healBonus: 7 } },
  'shard-lampstaff': { name: '碎晶燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 4, price: 1650, minLevel: 26, bonuses: { weaponAttack: 11, mpRegen: 3, healBonus: 9 } },
  'marsh-lampstaff': { name: '沼影燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 4, price: 3000, minLevel: 34, bonuses: { weaponAttack: 16, mpRegen: 4, healBonus: 11 } },
  'gale-lampstaff': { name: '疾風燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 4, price: 6400, minLevel: 40, bonuses: { weaponAttack: 18, mpRegen: 5, healBonus: 13 } },
  'vigil-lampstaff': { name: '守夜燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 4, price: 12500, minLevel: 48, bonuses: { weaponAttack: 26, mpRegen: 6, healBonus: 16 } },
  'lampbearer-lampstaff': { name: '執燈者的引燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 3, price: 600, minLevel: 15, classRestriction: ['lampbearer'], bonuses: { weaponAttack: 10, mpRegen: 3, healBonus: 8 } },
  'lampbearer-lanternrobe': { name: '執燈者的長明袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 4800, minLevel: 27, classRestriction: ['lampbearer'], bonuses: { defense: 22, magicResist: 4, mpRegen: 3 } },
  'lampbearer-wick-pendant': { name: '執燈者的長明墜', kind: 'armor', slot: 'necklace', rarity: 'rare', weight: 1, price: 9000, minLevel: 41, classRestriction: ['lampbearer'], bonuses: { defense: 4, mpRegen: 3, healBonus: 6 } },
  'book-lamp-valor': { name: '技能書：燈戰意', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 150, use: { kind: 'learn-skill', skillId: 'lamp-valor' } },
  'book-rally-command': { name: '技能書：號令', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 160, use: { kind: 'learn-skill', skillId: 'rally-command' } },
  'book-recall-companions': { name: '技能書：喚歸', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 170, use: { kind: 'learn-skill', skillId: 'recall-companions' } },
  'book-call-cinder-wisp': { name: '技能書：喚燼焰靈', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 170, use: { kind: 'learn-skill', skillId: 'call-cinder-wisp' } },
  'book-lamp-wisp': { name: '技能書：燈靈', kind: 'consumable', rarity: 'rare', weight: 1, price: 300, use: { kind: 'learn-skill', skillId: 'lamp-wisp' } },
  'book-mass-mend': { name: '技能書：群癒', kind: 'consumable', rarity: 'rare', weight: 1, price: 330, use: { kind: 'learn-skill', skillId: 'mass-mend' } },
  'book-ember-aegis': { name: '技能書：護燼', kind: 'consumable', rarity: 'rare', weight: 1, price: 350, use: { kind: 'learn-skill', skillId: 'ember-aegis' } },
  'book-dominion': { name: '技能書：統御', kind: 'consumable', rarity: 'rare', weight: 1, price: 400, use: { kind: 'learn-skill', skillId: 'dominion' } },
  'book-call-ash-thralls': { name: '技能書：喚灰燼僕從', kind: 'consumable', rarity: 'rare', weight: 1, price: 360, use: { kind: 'learn-skill', skillId: 'call-ash-thralls' } },
  'book-all-lamps': { name: '技能書：眾燈齊明', kind: 'consumable', rarity: 'rare', weight: 1, price: 900, use: { kind: 'learn-skill', skillId: 'all-lamps' } },
  'book-call-forge-wraith': { name: '技能書：喚爐心幽魂', kind: 'consumable', rarity: 'rare', weight: 1, price: 850, use: { kind: 'learn-skill', skillId: 'call-forge-wraith' } },
  ...smithGear,
  ...portItems,
  ...coastGear,
}
