import type { LootTable } from './loot'
import type { SkillDef } from './skills'
import type { HarmfulStatus } from './status'

/** 被動怪只有被攻擊才反擊；主動怪看到玩家（見 sightRange）就追上去。見 GLOSSARY。 */
export type MonsterBehaviour = 'passive' | 'aggressive'

/**
 * 怪物的法術：用玩家技能同一個資料形狀（SkillDef），只支援對玩家的魔法傷害與狀態；怪物沒有 MP，mpCost 與 cooldownMs 填 0，
 * 實際的冷卻看這裡的 cooldownMs。射程與視線規則與玩家一致（skill.range 必填）；沉默的怪物不施放 spell 技能。
 * 出手時間到了且有法術符合條件（冷卻好了、在射程內而且看得到）時，依序各抽一次 chance，第一個成功的施放；
 * 都沒成功就照一般的出手（近戰貼身、遠程在射程內）或等下一輪。
 */
export interface MonsterSpell {
  readonly skill: SkillDef
  /** 每次出手機會施放的機率，0 到 1。 */
  readonly chance: number
  /** 施放後這個法術多久不能再放。 */
  readonly cooldownMs: number
}

export interface MonsterKind {
  readonly name: string
  readonly behaviour: MonsterBehaviour
  readonly maxHp: number
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
  /** 魔法抗性，與玩家的魔法抗性同一個尺度（查 magicResistReductions）；魔法傷害與狀態成功率都吃它。 */
  readonly magicResist: number
  /** 各狀態的成功率修正（百分點，正數是更難被施加）。 */
  readonly statusResist?: Readonly<Partial<Record<HarmfulStatus, number>>>
  /** 完全免疫的狀態。 */
  readonly statusImmune?: readonly HarmfulStatus[]
  readonly attackIntervalMs: number
  /** 普通攻擊的射程（格）；沒給是 1（貼身近戰），大於 1 是遠程：追擊時走到射程內且看得到才出手，停在射程邊緣。 */
  readonly range?: number
  /** 會施放的法術；沒給就不施法。 */
  readonly spells?: readonly MonsterSpell[]
  /** 看穿隱身：玩家隱身時這種怪物視野不縮小、也不放棄追擊。 */
  readonly seesThroughStealth?: true
  readonly exp: number
  /** 追擊時的移動速度，單位為格／秒。 */
  readonly moveSpeed: number
  /** 主動怪看得到玩家的距離（格）；被動怪不看，填 0。 */
  readonly sightRange: number
  /** 追擊時離生成點超過這個距離（格）就放棄，走回生成點並補滿 HP。 */
  readonly leashRange: number
  /** 被擊殺後經過多久在原區域重生。 */
  readonly respawnMs: number
  /** 沒有掉寶表的怪物什麼都不掉。 */
  readonly loot?: LootTable
}

export const monsterRules = {
  /** 重生時生成點被佔住，就在這個半徑（格）內找最近的空格。 */
  respawnSearchRadius: 2,
} as const

export type MonsterKinds = Readonly<Record<string, MonsterKind>>

/** 怪物種類；鍵是生成點（地圖資料）引用的 id。強度與經驗隨區域遞增：近野外、野外深處、地城。 */
export const monsterKinds: MonsterKinds = {
  // 近野外：被動怪，新手區。甲蟲的甲殼與金幣必掉，讓 E2E 不必靠運氣。
  'ash-beetle': {
    name: '灰燼甲蟲',
    behaviour: 'passive',
    maxHp: 30,
    attack: 8,
    defense: 2,
    hit: 15,
    dodge: 5,
    magicResist: 0,
    attackIntervalMs: 2000,
    exp: 6,
    moveSpeed: 3,
    sightRange: 0,
    leashRange: 12,
    respawnMs: 45_000,
    loot: {
      entries: [
        { itemId: 'ash-shell', chance: 1 },
        { itemId: 'rusty-sword', chance: 0.05 },
        { itemId: 'leather-vest', chance: 0.05 },
        { itemId: 'carapace-vest', chance: 0.000768 },
        { itemId: 'moth-bow', chance: 0.0024 },
        { itemId: 'cinder-twig', chance: 0.0024 },
      ],
      gold: { min: 2, max: 6, chance: 1 },
    },
  },
  'ember-moth': {
    name: '餘燼飛蛾',
    behaviour: 'passive',
    maxHp: 26,
    attack: 9,
    defense: 1,
    hit: 20,
    dodge: 12,
    magicResist: 2,
    attackIntervalMs: 1600,
    exp: 7,
    moveSpeed: 4,
    sightRange: 0,
    leashRange: 12,
    respawnMs: 45_000,
    loot: {
      entries: [
        { itemId: 'moth-dust', chance: 0.8 },
        { itemId: 'rusty-sword', chance: 0.04 },
        { itemId: 'veil-fang', chance: 0.000768 },
        { itemId: 'moth-knives', chance: 0.0024 },
        { itemId: 'hp-potion', chance: 0.05 },
      ],
      gold: { min: 3, max: 7, chance: 0.9 },
    },
  },
  'ash-wolf': {
    name: '灰燼野狼',
    behaviour: 'aggressive',
    maxHp: 60,
    attack: 20,
    defense: 4,
    hit: 25,
    dodge: 10,
    magicResist: 1,
    attackIntervalMs: 1500,
    exp: 85,
    moveSpeed: 4.5,
    sightRange: 6,
    leashRange: 14,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'wolf-pelt', chance: 0.9 },
        { itemId: 'wolf-fang', chance: 0.002205 },
        { itemId: 'iron-sword', chance: 0.03 },
        { itemId: 'leather-vest', chance: 0.05 },
        { itemId: 'scale-armor', chance: 0.004 },
        { itemId: 'fang-bow', chance: 0.002 },
        { itemId: 'ash-weave-robe', chance: 0.004 },
        { itemId: 'hp-potion', chance: 0.1 },
        { itemId: 'hardened-arrow', chance: 0.06, quantity: 12 },
        { itemId: 'weapon-enhance-scroll', chance: 0.03 },
        { itemId: 'armor-enhance-scroll', chance: 0.03 },
        { itemId: 'blaze-weapon-scroll', chance: 0.006 },
        { itemId: 'blaze-armor-scroll', chance: 0.006 },
      ],
      gold: { min: 6, max: 12, chance: 0.9 },
    },
  },
  // 遠程怪：停在射程邊緣吐火，要找掩護或貼過去。目標裝備的掉率比野狼與野豬低一點，免得多一種怪稀釋了刷裝時間。
  'cinder-spitter': {
    name: '灼喉蜥',
    behaviour: 'aggressive',
    maxHp: 70,
    attack: 22,
    defense: 4,
    hit: 25,
    dodge: 8,
    magicResist: 3,
    range: 4,
    attackIntervalMs: 1800,
    exp: 95,
    moveSpeed: 3.5,
    sightRange: 7,
    leashRange: 14,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'wolf-fang', chance: 0.001785 },
        { itemId: 'charred-hide', chance: 0.000693 },
        { itemId: 'wolf-bone-staff', chance: 0.0017 },
        { itemId: 'hp-potion', chance: 0.1 },
        { itemId: 'mp-potion', chance: 0.08 },
        { itemId: 'hardened-arrow', chance: 0.06, quantity: 12 },
        { itemId: 'weapon-enhance-scroll', chance: 0.03 },
        { itemId: 'armor-enhance-scroll', chance: 0.03 },
        { itemId: 'blaze-weapon-scroll', chance: 0.006 },
        { itemId: 'blaze-armor-scroll', chance: 0.006 },
      ],
      gold: { min: 8, max: 16, chance: 0.9 },
    },
  },
  'cinder-boar': {
    name: '焦炭野豬',
    behaviour: 'aggressive',
    maxHp: 110,
    attack: 32,
    defense: 8,
    hit: 22,
    dodge: 4,
    magicResist: 3,
    attackIntervalMs: 2200,
    exp: 155,
    moveSpeed: 3.5,
    sightRange: 5,
    leashRange: 12,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'boar-tusk', chance: 0.8 },
        { itemId: 'iron-sword', chance: 0.04 },
        { itemId: 'scale-armor', chance: 0.006 },
        { itemId: 'cinder-blade', chance: 0.003 },
        { itemId: 'charred-hide', chance: 0.000882 },
        { itemId: 'fang-knives', chance: 0.002 },
        { itemId: 'book-frostbind', chance: 0.004 },
        { itemId: 'book-multishot', chance: 0.004 },
        { itemId: 'book-ember-surge', chance: 0.004 },
        { itemId: 'mp-potion', chance: 0.1 },
        { itemId: 'hardened-arrow', chance: 0.08, quantity: 15 },
        { itemId: 'weapon-enhance-scroll', chance: 0.03 },
        { itemId: 'armor-enhance-scroll', chance: 0.03 },
        { itemId: 'blaze-weapon-scroll', chance: 0.006 },
        { itemId: 'blaze-armor-scroll', chance: 0.006 },
      ],
      gold: { min: 10, max: 20, chance: 0.9 },
    },
  },
  // 地城：更強的主動怪，掉寶更好。
  'magma-imp': {
    name: '熔岩小鬼',
    behaviour: 'aggressive',
    maxHp: 150,
    attack: 60,
    defense: 10,
    hit: 40,
    dodge: 20,
    magicResist: 6,
    spells: [
      {
        skill: { name: '熔火彈', description: '小鬼吐出一團熔火', mpCost: 0, cooldownMs: 0, range: 6, spell: true, effect: { kind: 'magic-damage', power: 38 } },
        chance: 0.35,
        cooldownMs: 4000,
      },
    ],
    attackIntervalMs: 1600,
    exp: 855,
    moveSpeed: 4,
    sightRange: 7,
    leashRange: 16,
    respawnMs: 75_000,
    loot: {
      entries: [
        { itemId: 'imp-horn', chance: 0.7 },
        { itemId: 'cinder-blade', chance: 0.006 },
        { itemId: 'magma-axe', chance: 0.0035 },
        { itemId: 'slag-mail', chance: 0.003 },
        { itemId: 'slag-maul', chance: 0.003344 },
        { itemId: 'ember-plate', chance: 0.00296 },
        { itemId: 'ember-essence', chance: 0.0015 },
        { itemId: 'slag-bow', chance: 0.003 },
        { itemId: 'ember-scepter', chance: 0.003 },
        { itemId: 'book-hearth-quake', chance: 0.004 },
        { itemId: 'book-hearth-wall', chance: 0.003 },
        { itemId: 'book-undying-ember', chance: 0.003 },
        { itemId: 'book-pierce-shot', chance: 0.004 },
        { itemId: 'book-blood-for-mana', chance: 0.003 },
        { itemId: 'book-ward-of-ash', chance: 0.004 },
        { itemId: 'book-riposte-stance', chance: 0.0015 },
        { itemId: 'book-arrow-rain', chance: 0.0015 },
        { itemId: 'greater-hp-potion', chance: 0.08 },
        { itemId: 'clinging-arrow', chance: 0.05, quantity: 8 },
        { itemId: 'weapon-enhance-scroll', chance: 0.03 },
        { itemId: 'armor-enhance-scroll', chance: 0.03 },
        { itemId: 'blaze-weapon-scroll', chance: 0.006 },
        { itemId: 'blaze-armor-scroll', chance: 0.006 },
      ],
      gold: { min: 20, max: 40, chance: 1 },
    },
  },
  'slag-golem': {
    name: '熔渣石像',
    behaviour: 'aggressive',
    maxHp: 420,
    attack: 90,
    defense: 20,
    hit: 35,
    dodge: 2,
    magicResist: 8,
    statusImmune: ['sleep'],
    seesThroughStealth: true,
    attackIntervalMs: 3000,
    exp: 2850,
    moveSpeed: 2.5,
    sightRange: 5,
    leashRange: 10,
    respawnMs: 90_000,
    loot: {
      entries: [
        { itemId: 'golem-core', chance: 0.7 },
        { itemId: 'magma-axe', chance: 0.008 },
        { itemId: 'slag-mail', chance: 0.01 },
        { itemId: 'slag-maul', chance: 0.002936 },
        { itemId: 'ember-plate', chance: 0.0022 },
        { itemId: 'ember-essence', chance: 0.003 },
        { itemId: 'slag-knives', chance: 0.003 },
        { itemId: 'ember-silk-robe', chance: 0.004 },
        { itemId: 'book-hush', chance: 0.004 },
        { itemId: 'book-smoke-shroud', chance: 0.003 },
        { itemId: 'book-firestorm', chance: 0.003 },
        { itemId: 'book-twin-fang', chance: 0.004 },
        { itemId: 'book-desperation', chance: 0.003 },
        { itemId: 'book-ember-fall', chance: 0.0015 },
        { itemId: 'book-blood-strike', chance: 0.0015 },
        { itemId: 'greater-hp-potion', chance: 0.1 },
        { itemId: 'clinging-arrow', chance: 0.06, quantity: 10 },
        { itemId: 'weapon-enhance-scroll', chance: 0.03 },
        { itemId: 'armor-enhance-scroll', chance: 0.03 },
        { itemId: 'blaze-weapon-scroll', chance: 0.006 },
        { itemId: 'blaze-armor-scroll', chance: 0.006 },
      ],
      gold: { min: 35, max: 70, chance: 1 },
    },
  },
}
