import type { AttributeKey, Attributes, DerivedStatKey } from './character'
import type { StatusKind } from './status'

/** 出手優先序的一項：技能 id 加觸發條件；條件都成立才試著出手，沒學會、冷卻中、MP 不夠由核心拒絕。 */
export interface SkillRule {
  readonly skillId: string
  /** 目標的最大 HP 至少這麼多才用（小怪靠普通攻擊就夠，不浪費 MP）。 */
  readonly targetMaxHpAtLeast?: number
  /** 自己的 HP 比例低於這個值才用。 */
  readonly hpBelow?: number
  /** 這個技能的增益還在生效時不重複施放。 */
  readonly unlessBuffed?: true
  /** 自己身上已有這種狀態（如隱身）時不重複施放。 */
  readonly unlessStatus?: StatusKind
}

/** 典型玩家（src/core/balance-bot.ts）的職業策略：機器人只有一套流程，職業差異全寫在這一筆。 */
export interface BotStrategy {
  /** 建角配點（總和等於職業的建角點數）。 */
  readonly creation: Attributes
  /** 升級點數依序輪替分配的屬性。 */
  readonly pointRotation: readonly AttributeKey[]
  /** 典型玩家只撿、買、穿這些武器類型（獵燼者不換成近戰武器）。 */
  readonly weaponTypes: readonly string[]
  /** 估「打不打得動」用的輸出：衍生數值 stat（扣怪物防禦，魔法不扣）加上固定的 bonus（主力法術的威力）。 */
  readonly damage: { readonly stat: DerivedStatKey; readonly bonus?: number; readonly ignoresDefense?: true }
  /** 出手優先序：每個決策步由上而下全部試一遍。 */
  readonly skillRules: readonly SkillRule[]
  /** 補給清單：回城補到的藥水數量（HP 藥水、MP 藥水）。 */
  readonly potions: { readonly hp: number; readonly mp: number }
  /** 補給清單：箭矢；低於 lowAt 支就回城，補到 target 支。 */
  readonly ammo?: { readonly itemId: string; readonly target: number; readonly lowAt: number }
  /** 戰鬥中 HP（或 MP）比例低於這個值就喝藥；沒給 mp 就不喝 MP 藥水。 */
  readonly drinkBelow: { readonly hp: number; readonly mp?: number }
  /** 休息門檻：HP（或 MP）比例低於 Below 就開始休息，回到 Until 才停；MP 沒給就不看 MP。 */
  readonly rest: { readonly hpBelow: number; readonly hpUntil: number; readonly mpBelow?: number; readonly mpUntil?: number }
}

/**
 * 每個職業一筆（鍵是職業 id）；數值依平衡模擬實測調整。這一輪的操作範圍（規格「balance-bot」）：
 * 守爐衛只用基礎近戰加起手技能；獵燼者用弓與起手技能、沒箭回城補給；焰語者攻擊法術加 MP 休息；煙行者先隱身突襲、低血喝藥。
 */
export const balanceStrategies: Readonly<Record<string, BotStrategy>> = {
  warden: {
    creation: { str: 3, dex: 2, con: 2, int: 2, spi: 3 },
    pointRotation: ['str', 'con', 'str', 'dex'],
    weaponTypes: ['one-handed-blade', 'two-handed-blade', 'blunt'],
    damage: { stat: 'meleeDamage' },
    skillRules: [
      { skillId: 'flame-strike', targetMaxHpAtLeast: 60 },
      { skillId: 'battle-fervor', targetMaxHpAtLeast: 100, unlessBuffed: true },
      { skillId: 'ash-ward', targetMaxHpAtLeast: 100, hpBelow: 0.7, unlessBuffed: true },
    ],
    potions: { hp: 4, mp: 0 },
    drinkBelow: { hp: 0.4 },
    rest: { hpBelow: 0.65, hpUntil: 0.95 },
  },
  ashhunter: {
    creation: { str: 3, dex: 3, con: 3, int: 0, spi: 3 },
    pointRotation: ['dex', 'con', 'dex', 'str'],
    weaponTypes: ['bow'],
    damage: { stat: 'rangedDamage' },
    skillRules: [
      { skillId: 'precise-shot' },
      { skillId: 'cinder-arrow', targetMaxHpAtLeast: 100 },
    ],
    potions: { hp: 4, mp: 0 },
    ammo: { itemId: 'ash-arrow', target: 130, lowAt: 45 },
    drinkBelow: { hp: 0.4 },
    rest: { hpBelow: 0.65, hpUntil: 0.95 },
  },
  flamespeaker: {
    creation: { str: 0, dex: 0, con: 4, int: 8, spi: 4 },
    pointRotation: ['int', 'con', 'spi', 'int'],
    weaponTypes: ['staff'],
    damage: { stat: 'magicDamage', bonus: 14, ignoresDefense: true },
    skillRules: [
      { skillId: 'firebolt' },
      { skillId: 'mend', hpBelow: 0.5 },
    ],
    potions: { hp: 3, mp: 4 },
    drinkBelow: { hp: 0.4, mp: 0.1 },
    rest: { hpBelow: 0.5, hpUntil: 0.95, mpBelow: 0.2, mpUntil: 0.9 },
  },
  smokewalker: {
    creation: { str: 5, dex: 4, con: 5, int: 0, spi: 0 },
    pointRotation: ['str', 'con', 'dex', 'con'],
    weaponTypes: ['dual-daggers'],
    damage: { stat: 'meleeDamage' },
    skillRules: [
      { skillId: 'smoke-veil', unlessStatus: 'stealth' },
      { skillId: 'ambush' },
    ],
    potions: { hp: 6, mp: 0 },
    drinkBelow: { hp: 0.5 },
    rest: { hpBelow: 0.65, hpUntil: 0.95 },
  },
  lampbearer: {
    creation: { str: 4, dex: 0, con: 4, int: 4, spi: 3 },
    pointRotation: ['str', 'con', 'int', 'con'],
    weaponTypes: ['lamp-staff'],
    damage: { stat: 'meleeDamage' },
    skillRules: [
      { skillId: 'lamp-ward', targetMaxHpAtLeast: 100, hpBelow: 0.7, unlessBuffed: true },
      { skillId: 'lamp-mend', hpBelow: 0.5 },
    ],
    potions: { hp: 6, mp: 0 },
    drinkBelow: { hp: 0.4 },
    rest: { hpBelow: 0.5, hpUntil: 0.9 },
  },
  bladedancer: {
    creation: { str: 5, dex: 4, con: 5, int: 0, spi: 0 },
    pointRotation: ['str', 'con', 'dex', 'con'],
    weaponTypes: ['whirl-blade'],
    damage: { stat: 'meleeDamage' },
    skillRules: [
      { skillId: 'swift-cut' },
      { skillId: 'whirl-slash' },
      { skillId: 'triple-edge' },
    ],
    potions: { hp: 5, mp: 0 },
    drinkBelow: { hp: 0.5 },
    rest: { hpBelow: 0.65, hpUntil: 0.95 },
  },
}
