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
  /** 擊殺時加減的聲望（必填、有正負號）；不受倍率影響，休閒模式不加減。 */
  readonly reputation: number
  /** 溫馴生物：只有玩家明確點選才會成為目標，範圍技能與自動選目標一律排除它（見 GLOSSARY「溫馴生物」）。 */
  readonly tame?: true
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
  /** 首領重生間隔（毫秒）：數分鐘級，明顯長於一般怪；與一般怪一樣不隨倍率縮放。 */
  bossRespawnMs: 480_000,
} as const

export type MonsterKinds = Readonly<Record<string, MonsterKind>>

/** 怪物種類；鍵是生成點（地圖資料）引用的 id。強度與經驗隨區域遞增：近野外、野外深處、地城；每區末尾各有一隻首領（見 src/data/zones.ts）。 */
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
    reputation: 1,
    moveSpeed: 3,
    sightRange: 0,
    leashRange: 12,
    respawnMs: 45_000,
    loot: {
      entries: [
        { itemId: 'ash-shell', ratio: 4 },
        { itemId: 'rusty-sword', ratio: 0.34 },
        { itemId: 'leather-vest', ratio: 0.34 },
        { itemId: 'carapace-vest', ratio: 0.8 },
        { itemId: 'moth-bow', ratio: 0.5 },
        { itemId: 'cinder-twig', ratio: 0.5 },
        { itemId: 'shell-greatsword', ratio: 0.8 },
        { itemId: 'beetle-mail', ratio: 0.8 },
        { itemId: 'moth-hood', ratio: 0.5 },
        { itemId: 'moth-slippers', ratio: 0.5 },
        { itemId: 'veil-fang', ratio: 0.8 },
        { itemId: 'carapace-mace', ratio: 0.8 },
        { itemId: 'beetle-plate', ratio: 0.8 },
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
    reputation: 1,
    moveSpeed: 4,
    sightRange: 0,
    leashRange: 12,
    respawnMs: 45_000,
    loot: {
      entries: [
        { itemId: 'moth-dust', ratio: 3 },
        { itemId: 'rusty-sword', ratio: 0.34 },
        { itemId: 'veil-fang', ratio: 0.8 },
        { itemId: 'moth-knives', ratio: 0.5 },
        { itemId: 'carapace-mace', ratio: 0.8 },
        { itemId: 'beetle-plate', ratio: 0.8 },
        { itemId: 'moth-silk-gloves', ratio: 0.5 },
        { itemId: 'shell-greatsword', ratio: 0.8 },
        { itemId: 'beetle-mail', ratio: 0.8 },
        { itemId: 'carapace-vest', ratio: 0.8 },
        { itemId: 'hp-potion', ratio: 0.34 },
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
    exp: 55,
    reputation: 2,
    moveSpeed: 4.5,
    sightRange: 6,
    leashRange: 14,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'wolf-pelt', ratio: 3 },
        { itemId: 'wolf-fang', ratio: 0.8 },
        { itemId: 'iron-sword', ratio: 0.6 },
        { itemId: 'leather-vest', ratio: 0.34 },
        { itemId: 'scale-armor', ratio: 0.8 },
        { itemId: 'fang-bow', ratio: 0.5 },
        { itemId: 'ash-weave-robe', ratio: 0.8 },
        { itemId: 'tusk-greatsword', ratio: 0.8 },
        { itemId: 'wolf-hood', ratio: 0.7 },
        { itemId: 'wolf-gloves', ratio: 0.7 },
        { itemId: 'wolf-boots', ratio: 0.7 },
        { itemId: 'boar-hammer', ratio: 0.8 },
        { itemId: 'tusk-plate', ratio: 0.8 },
        { itemId: 'charred-hide', ratio: 0.8 },
        { itemId: 'game-meat', ratio: 0.7 },
        { itemId: 'hp-potion', ratio: 0.34 },
        { itemId: 'hardened-arrow', ratio: 1.2, quantity: 12 },
        { itemId: 'weapon-enhance-scroll', ratio: 0.6 },
        { itemId: 'armor-enhance-scroll', ratio: 0.6 },
        { itemId: 'blaze-weapon-scroll', ratio: 0.6 },
        { itemId: 'blaze-armor-scroll', ratio: 0.6 },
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
    exp: 62,
    reputation: 2,
    moveSpeed: 3.5,
    sightRange: 7,
    leashRange: 14,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'wolf-fang', ratio: 0.8 },
        { itemId: 'charred-hide', ratio: 0.8 },
        { itemId: 'wolf-bone-staff', ratio: 0.5 },
        { itemId: 'boar-hammer', ratio: 0.8 },
        { itemId: 'wolf-hood', ratio: 0.7 },
        { itemId: 'wolf-gloves', ratio: 0.7 },
        { itemId: 'wolf-boots', ratio: 0.7 },
        { itemId: 'tusk-greatsword', ratio: 0.8 },
        { itemId: 'tusk-plate', ratio: 0.8 },
        { itemId: 'scale-armor', ratio: 0.8 },
        { itemId: 'ash-weave-robe', ratio: 0.8 },
        { itemId: 'hp-potion', ratio: 0.34 },
        { itemId: 'mp-potion', ratio: 0.34 },
        { itemId: 'hardened-arrow', ratio: 1.2, quantity: 12 },
        { itemId: 'weapon-enhance-scroll', ratio: 0.6 },
        { itemId: 'armor-enhance-scroll', ratio: 0.6 },
        { itemId: 'blaze-weapon-scroll', ratio: 0.6 },
        { itemId: 'blaze-armor-scroll', ratio: 0.6 },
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
    exp: 100,
    reputation: 2,
    moveSpeed: 3.5,
    sightRange: 5,
    leashRange: 12,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'boar-tusk', ratio: 2.7 },
        { itemId: 'iron-sword', ratio: 0.8 },
        { itemId: 'scale-armor', ratio: 0.8 },
        { itemId: 'charred-hide', ratio: 0.8 },
        { itemId: 'game-meat', ratio: 0.7 },
        { itemId: 'fang-knives', ratio: 0.5 },
        { itemId: 'tusk-plate', ratio: 0.8 },
        { itemId: 'wolf-hood', ratio: 0.7 },
        { itemId: 'wolf-gloves', ratio: 0.7 },
        { itemId: 'wolf-boots', ratio: 0.7 },
        { itemId: 'wolf-fang', ratio: 0.8 },
        { itemId: 'tusk-greatsword', ratio: 0.8 },
        { itemId: 'boar-hammer', ratio: 0.8 },
        { itemId: 'ash-weave-robe', ratio: 0.8 },
        { itemId: 'book-frostbind', ratio: 0.5 },
        { itemId: 'book-multishot', ratio: 0.5 },
        { itemId: 'book-ember-surge', ratio: 0.5 },
        { itemId: 'mp-potion', ratio: 0.34 },
        { itemId: 'hardened-arrow', ratio: 1.6, quantity: 15 },
        { itemId: 'weapon-enhance-scroll', ratio: 0.6 },
        { itemId: 'armor-enhance-scroll', ratio: 0.6 },
        { itemId: 'blaze-weapon-scroll', ratio: 0.6 },
        { itemId: 'blaze-armor-scroll', ratio: 0.6 },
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
    exp: 640,
    reputation: 3,
    moveSpeed: 4,
    sightRange: 7,
    leashRange: 16,
    respawnMs: 75_000,
    loot: {
      entries: [
        { itemId: 'imp-horn', ratio: 2.4 },
        { itemId: 'cinder-blade', ratio: 1 },
        { itemId: 'magma-axe', ratio: 1 },
        { itemId: 'slag-mail', ratio: 1 },
        { itemId: 'magma-mace', ratio: 1 },
        { itemId: 'ember-hood', ratio: 1 },
        { itemId: 'ember-gloves', ratio: 1 },
        { itemId: 'ember-boots', ratio: 1 },
        { itemId: 'ember-essence', ratio: 0.5 },
        { itemId: 'slag-bow', ratio: 0.5 },
        { itemId: 'ember-scepter', ratio: 0.5 },
        { itemId: 'slag-hauberk', ratio: 1 },
        { itemId: 'ember-silk-robe', ratio: 1 },
        { itemId: 'book-hearth-quake', ratio: 0.5 },
        { itemId: 'book-hearth-wall', ratio: 0.5 },
        { itemId: 'book-undying-ember', ratio: 0.5 },
        { itemId: 'book-pierce-shot', ratio: 0.5 },
        { itemId: 'book-blood-for-mana', ratio: 0.5 },
        { itemId: 'book-ward-of-ash', ratio: 0.5 },
        { itemId: 'book-riposte-stance', ratio: 0.5 },
        { itemId: 'book-arrow-rain', ratio: 0.5 },
        { itemId: 'greater-hp-potion', ratio: 1.6 },
        { itemId: 'clinging-arrow', quantity: 8 },
        { itemId: 'weapon-enhance-scroll', ratio: 0.6 },
        { itemId: 'armor-enhance-scroll', ratio: 0.6 },
        { itemId: 'blaze-weapon-scroll', ratio: 0.6 },
        { itemId: 'blaze-armor-scroll', ratio: 0.6 },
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
    exp: 2100,
    reputation: 4,
    moveSpeed: 2.5,
    sightRange: 5,
    leashRange: 10,
    respawnMs: 90_000,
    loot: {
      entries: [
        { itemId: 'golem-core', ratio: 2.4 },
        { itemId: 'magma-axe', ratio: 1 },
        { itemId: 'slag-mail', ratio: 1 },
        { itemId: 'ember-essence', ratio: 0.6 },
        { itemId: 'slag-knives', ratio: 0.5 },
        { itemId: 'ember-silk-robe', ratio: 1 },
        { itemId: 'slag-hauberk', ratio: 1 },
        { itemId: 'ember-hood', ratio: 1 },
        { itemId: 'ember-gloves', ratio: 1 },
        { itemId: 'ember-boots', ratio: 1 },
        { itemId: 'cinder-blade', ratio: 1 },
        { itemId: 'magma-mace', ratio: 1 },
        { itemId: 'book-hush', ratio: 0.5 },
        { itemId: 'book-smoke-shroud', ratio: 0.5 },
        { itemId: 'book-firestorm', ratio: 0.5 },
        { itemId: 'book-twin-fang', ratio: 0.5 },
        { itemId: 'book-desperation', ratio: 0.5 },
        { itemId: 'book-ember-fall', ratio: 0.5 },
        { itemId: 'book-blood-strike', ratio: 0.5 },
        { itemId: 'greater-hp-potion', ratio: 1.8 },
        { itemId: 'clinging-arrow', ratio: 1.2, quantity: 10 },
        { itemId: 'weapon-enhance-scroll', ratio: 0.6 },
        { itemId: 'armor-enhance-scroll', ratio: 0.6 },
        { itemId: 'blaze-weapon-scroll', ratio: 0.6 },
        { itemId: 'blaze-armor-scroll', ratio: 0.6 },
      ],
      gold: { min: 35, max: 70, chance: 1 },
    },
  },
  // 溫馴生物（見 GLOSSARY）：被動怪的規則，不計入練功區的怪物清單；擊殺大幅扣聲望，給少量經驗與必掉的少量金幣當誘惑。
  'ash-fawn': {
    name: '灰燼小鹿',
    behaviour: 'passive',
    maxHp: 20,
    attack: 2,
    defense: 0,
    hit: 5,
    dodge: 5,
    magicResist: 0,
    attackIntervalMs: 2000,
    exp: 2,
    reputation: -300,
    tame: true,
    moveSpeed: 3,
    sightRange: 0,
    leashRange: 8,
    respawnMs: 45_000,
    loot: { entries: [], gold: { min: 1, max: 2, chance: 1 } },
  },
  'scorch-gazelle': {
    name: '焦原羚',
    behaviour: 'passive',
    maxHp: 60,
    attack: 5,
    defense: 1,
    hit: 8,
    dodge: 8,
    magicResist: 0,
    attackIntervalMs: 2000,
    exp: 15,
    reputation: -300,
    tame: true,
    moveSpeed: 3,
    sightRange: 0,
    leashRange: 8,
    respawnMs: 45_000,
    loot: { entries: [], gold: { min: 3, max: 5, chance: 1 } },
  },
  // 首領：普通怪物種類，掉寶表標 boss（只有它能放史詩）；被動，不去追人，要玩家上門挑戰，重生間隔見 monsterRules.bossRespawnMs。
  // 生命約 8 倍、經驗約 5 倍以上於同區最強的一般怪，攻擊明顯更高；金幣必掉且遠多於一般怪。
  'ash-broodmother': {
    name: '灰燼巢母',
    behaviour: 'passive',
    maxHp: 240,
    attack: 16,
    defense: 4,
    hit: 22,
    dodge: 6,
    magicResist: 3,
    attackIntervalMs: 2000,
    exp: 40,
    reputation: 25,
    moveSpeed: 3,
    sightRange: 0,
    leashRange: 10,
    respawnMs: monsterRules.bossRespawnMs,
    loot: {
      boss: true,
      entries: [
        { itemId: 'brood-maul', ratio: 1.5 },
        { itemId: 'brood-carapace', ratio: 1.5 },
        { itemId: 'veil-fang', ratio: 1 },
        { itemId: 'carapace-vest', ratio: 1 },
        { itemId: 'ash-shell', ratio: 4 },
        { itemId: 'hp-potion', ratio: 1.6 },
        { itemId: 'greater-hp-potion', ratio: 1.5 },
      ],
      gold: { min: 60, max: 100, chance: 1 },
    },
  },
  'ash-packlord': {
    name: '灰燼狼王',
    behaviour: 'passive',
    maxHp: 880,
    attack: 55,
    defense: 10,
    hit: 30,
    dodge: 10,
    magicResist: 4,
    attackIntervalMs: 1800,
    exp: 800,
    reputation: 40,
    moveSpeed: 4,
    sightRange: 0,
    leashRange: 12,
    respawnMs: monsterRules.bossRespawnMs,
    loot: {
      boss: true,
      entries: [
        { itemId: 'packlord-maul', ratio: 1.5 },
        { itemId: 'packlord-plate', ratio: 1.5 },
        { itemId: 'wolf-fang', ratio: 1 },
        { itemId: 'charred-hide', ratio: 1 },
        { itemId: 'wolf-pelt', ratio: 3 },
        { itemId: 'greater-hp-potion', ratio: 1.5 },
        { itemId: 'weapon-enhance-scroll', ratio: 1.5 },
        { itemId: 'armor-enhance-scroll', ratio: 1.5 },
        { itemId: 'blaze-weapon-scroll', ratio: 1.5 },
        { itemId: 'blaze-armor-scroll', ratio: 1.5 },
      ],
      gold: { min: 250, max: 400, chance: 1 },
    },
  },
  'forge-colossus': {
    name: '熔鐵巨像',
    behaviour: 'passive',
    maxHp: 2520,
    attack: 92,
    defense: 4,
    hit: 40,
    dodge: 2,
    magicResist: 10,
    statusImmune: ['sleep'],
    attackIntervalMs: 3000,
    exp: 14500,
    reputation: 60,
    moveSpeed: 2.5,
    sightRange: 0,
    leashRange: 10,
    respawnMs: monsterRules.bossRespawnMs,
    loot: {
      boss: true,
      entries: [
        { itemId: 'slag-maul', ratio: 1.5 },
        { itemId: 'ember-plate', ratio: 1.5 },
        { itemId: 'magma-axe', ratio: 1 },
        { itemId: 'slag-mail', ratio: 1 },
        { itemId: 'golem-core', ratio: 3 },
        { itemId: 'greater-hp-potion', ratio: 1.5 },
        { itemId: 'weapon-enhance-scroll', ratio: 1.5 },
        { itemId: 'armor-enhance-scroll', ratio: 1.5 },
        { itemId: 'blaze-weapon-scroll', ratio: 1.5 },
        { itemId: 'blaze-armor-scroll', ratio: 1.5 },
      ],
      gold: { min: 800, max: 1200, chance: 1 },
    },
  },
}
