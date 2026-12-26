import { coastMonsterKinds } from './monsters-coast'
import { wildlife } from './monsters-wildlife'
import type { LootTable } from './loot'
import type { SkillDef } from './skills'
import { ferryMonsterKinds } from './monsters-ferry'
import { keepMonsterKinds } from './monsters-keep'
import { bossImmunities, type HarmfulStatus } from './status'

/** 被動怪只有被攻擊才反擊；主動怪看到玩家（見 sightRange）就追上去。見 GLOSSARY。 */
export type MonsterBehaviour = 'passive' | 'aggressive'

/**
 * 怪物的法術與技能：用玩家技能同一個資料形狀（SkillDef），支援物理重擊（strike：走命中、迴避與防禦）、魔法傷害（magic-damage：走魔法抗性、
 * 必中、不吃防禦）與對敵人的狀態；怪物沒有 MP，mpCost 與 cooldownMs 填 0，實際的冷卻看這裡的 cooldownMs。
 * skill.shape 是目標形狀（單體、直線、以目標為中心的圓、自身圓），敵方目標範圍內各自獨立結算，不傷其他怪物、不計入安全區；
 * 射程與視線規則與玩家一致（skill.range 必填，自身圓可省略、用半徑）；沉默的怪物不施放 skill.spell 標為法術的技能（物理技能不受影響）。
 * skill.castMs 是前搖（預設沒有，立刻生效）：開始時發事件標出範圍，時間到才依當時的位置重新選目標，前搖中被控制、被沉默（法術）就取消。
 * 出手時間到了且有法術符合條件（冷卻好了、在射程內而且看得到）時，依序各抽一次 chance，第一個成功的施放；
 * 都沒成功就照一般的出手（近戰貼身、遠程在射程內）或等下一輪。
 */
export interface MonsterSpell {
  /** 每次生成後首次追擊時，先在原地嘗試施放一次；仍受射程、視線、沉默與冷卻限制。 */
  readonly opening?: boolean
  readonly skill: SkillDef
  /** 每次出手機會施放的機率，0 到 1。 */
  readonly chance: number
  /** 施放後這個法術多久不能再放。 */
  readonly cooldownMs: number
}

/** 首領專屬的資料（見 GLOSSARY「首領」）：重生間隔、追擊範圍、是否看穿隱身與免疫的狀態都以這裡為準，一般怪的同名欄位不適用。 */
export interface BossTraits {
  /** 被擊殺後到再現的間隔（毫秒）：不隨倍率縮放，計時存在世界狀態上（跨換圖與存檔），不走一般怪的重生佇列。 */
  readonly respawnMs: number
  /** 追擊時離生成點超過這個距離（格）就放棄，走回生成點並補滿 HP。 */
  readonly leashRange: number
  /** 看穿隱身：玩家隱身時視野不縮小、也不放棄追擊。 */
  readonly seesThroughStealth: boolean
  /** 完全免疫的狀態。 */
  readonly statusImmune: readonly HarmfulStatus[]
}

/** 一般怪與首領共有的欄位。 */
interface MonsterBase {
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
  readonly attackIntervalMs: number
  /** 普通攻擊的射程（格）；沒給是 1（貼身近戰），大於 1 是遠程：追擊時走到射程內且看得到才出手，停在射程邊緣。 */
  readonly range?: number
  /** 會施放的法術；沒給就不施法。 */
  readonly spells?: readonly MonsterSpell[]
  readonly exp: number
  /** 擊殺時加減的聲望（必填、有正負號）；不受倍率影響，休閒模式不加減。 */
  readonly reputation: number
  /** 溫馴生物：只有玩家明確點選才會成為目標，範圍技能與自動選目標一律排除它（見 GLOSSARY「溫馴生物」）。 */
  readonly tame?: true
  /** 追擊時的移動速度，單位為格／秒。 */
  readonly moveSpeed: number
  /** 主動怪看得到玩家的距離（格）；被動怪不看，填 0。 */
  readonly sightRange: number
  /** 設為 false 時待機守在生成點，追擊與返回照常。 */
  readonly idlePatrol?: boolean
  /** 沒有掉寶表的怪物什麼都不掉。 */
  readonly loot?: LootTable
}

/** 一般怪：追擊範圍、重生間隔（進重生佇列，換地圖作廢）、可選的免疫與看穿隱身都在自己身上。 */
export interface OrdinaryMonsterKind extends MonsterBase {
  readonly boss?: undefined
  /** 追擊時離生成點超過這個距離（格）就放棄，走回生成點並補滿 HP。 */
  readonly leashRange: number
  /** 被擊殺後經過多久在原區域重生。 */
  readonly respawnMs: number
  /** 完全免疫的狀態。 */
  readonly statusImmune?: readonly HarmfulStatus[]
  /** 看穿隱身：玩家隱身時這種怪物視野不縮小、也不放棄追擊。 */
  readonly seesThroughStealth?: true
}

/** 首領：重生、追擊範圍、免疫與看穿隱身都由 boss 欄位決定，不走一般怪的欄位。 */
export interface BossMonsterKind extends MonsterBase {
  readonly boss: BossTraits
  readonly leashRange?: undefined
  readonly respawnMs?: undefined
  readonly statusImmune?: undefined
  readonly seesThroughStealth?: undefined
}

export type MonsterKind = OrdinaryMonsterKind | BossMonsterKind

export const monsterRules = {
  /** 重生時生成點被佔住，就在這個半徑（格）內找最近的空格。 */
  respawnSearchRadius: 2,
  /** 同一張地圖上任兩個生成點（一般、溫馴與首領）至少相隔的格數（切比雪夫距離）。 */
  minSpawnSpacing: 3,
} as const

export type MonsterKinds = Readonly<Record<string, MonsterKind>>

// 大陸近野外有更多生成點，清空一輪後留出等重生的時間。
const nearFieldRespawnMs = 210_000

/** 怪物種類；鍵是生成點（地圖資料）引用的 id。強度與經驗隨區域遞增：近野外、野外深處、地城，再往後的鏽蝕荒原與熄火礦坑在 monsters-ferry.ts；每區末尾各有一隻首領（見 src/data/zones.ts）。 */
const originalKinds: MonsterKinds = {
  // 近野外：被動怪，新手區。甲蟲的甲殼與金幣必掉，讓 E2E 不必靠運氣。
  'ash-beetle': {
    name: '灰燼甲蟲',
    behaviour: 'passive',
    maxHp: 30,
    attack: 8,
    defense: 2,
    hit: 15,
    dodge: 5,
    magicResist: 4,
    attackIntervalMs: 2000,
    exp: 0.5,
    reputation: 1,
    moveSpeed: 3,
    sightRange: 0,
    leashRange: 12,
    respawnMs: nearFieldRespawnMs,
    loot: {
      entries: [
        { itemId: 'ash-shell', ratio: 4 },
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
    magicResist: 6,
    attackIntervalMs: 1600,
    exp: 0.5,
    reputation: 1,
    moveSpeed: 4,
    sightRange: 0,
    leashRange: 12,
    respawnMs: nearFieldRespawnMs,
    loot: {
      entries: [
        { itemId: 'moth-whirl', ratio: 0.5 },
        { itemId: 'moth-lampstaff', ratio: 0.5 },
        { itemId: 'moth-dust', ratio: 3 },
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
  // 近野外的深處：比淺處的甲蟲與飛蛾更肥、更痛，數量較少，守在靠出口的那一側。
  'scorch-mantis': {
    name: '焦殼螳',
    behaviour: 'passive',
    maxHp: 38,
    attack: 13,
    defense: 3,
    hit: 18,
    dodge: 6,
    magicResist: 5,
    attackIntervalMs: 1800,
    exp: 0.6,
    reputation: 1,
    moveSpeed: 3.5,
    sightRange: 0,
    leashRange: 12,
    respawnMs: nearFieldRespawnMs,
    loot: {
      entries: [
        { itemId: 'moth-whirl', ratio: 0.5 },
        { itemId: 'moth-lampstaff', ratio: 0.5 },
        { itemId: 'ash-shell', ratio: 3 },
        { itemId: 'carapace-vest', ratio: 0.8 },
        { itemId: 'moth-bow', ratio: 0.5 },
        { itemId: 'cinder-twig', ratio: 0.5 },
        { itemId: 'shell-greatsword', ratio: 0.8 },
        { itemId: 'beetle-mail', ratio: 0.8 },
        { itemId: 'moth-hood', ratio: 0.5 },
        { itemId: 'moth-slippers', ratio: 0.5 },
        { itemId: 'moth-silk-gloves', ratio: 0.5 },
        { itemId: 'veil-fang', ratio: 0.8 },
        { itemId: 'moth-knives', ratio: 0.5 },
        { itemId: 'carapace-mace', ratio: 0.8 },
        { itemId: 'beetle-plate', ratio: 0.8 },
        { itemId: 'hp-potion', ratio: 0.34 },
      ],
      gold: { min: 4, max: 8, chance: 0.9 },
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
    exp: 3.5,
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
  // 野外深處的淺處：貼地俯衝的主動怪，比野狼脆一點、快一點。
  'ember-crow': {
    name: '餘燼鴉',
    behaviour: 'aggressive',
    maxHp: 50,
    attack: 18,
    defense: 3,
    hit: 28,
    dodge: 14,
    magicResist: 2,
    attackIntervalMs: 1400,
    exp: 3,
    reputation: 2,
    moveSpeed: 5,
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
        { itemId: 'wolf-bone-staff', ratio: 0.5 },
        { itemId: 'ash-weave-robe', ratio: 0.8 },
        { itemId: 'tusk-greatsword', ratio: 0.8 },
        { itemId: 'wolf-hood', ratio: 0.7 },
        { itemId: 'wolf-gloves', ratio: 0.7 },
        { itemId: 'wolf-boots', ratio: 0.7 },
        { itemId: 'boar-hammer', ratio: 0.8 },
        { itemId: 'tusk-plate', ratio: 0.8 },
        { itemId: 'charred-hide', ratio: 0.8 },
        { itemId: 'hp-potion', ratio: 0.34 },
        { itemId: 'weapon-enhance-scroll', ratio: 0.6 },
        { itemId: 'armor-enhance-scroll', ratio: 0.6 },
        { itemId: 'blaze-weapon-scroll', ratio: 0.6 },
        { itemId: 'blaze-armor-scroll', ratio: 0.6 },
      ],
      gold: { min: 5, max: 11, chance: 0.9 },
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
    exp: 4,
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
    magicResist: 2,
    attackIntervalMs: 2200,
    exp: 5.5,
    reputation: 2,
    moveSpeed: 3.5,
    sightRange: 5,
    leashRange: 12,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'fang-whirl', ratio: 0.5 },
        { itemId: 'fang-lampstaff', ratio: 0.5 },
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
        { itemId: 'book-opening', ratio: 0.5 },
        { itemId: 'book-lamp-wisp', ratio: 0.5 },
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
    attack: 36,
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
    exp: 36,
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
        { itemId: 'slag-bow', ratio: 1.1 },
        { itemId: 'ember-scepter', ratio: 1.6 },
        { itemId: 'slag-hauberk', ratio: 1 },
        { itemId: 'ember-silk-robe', ratio: 1 },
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
  // 地城的淺處：盤旋的主動怪，閃得快、打得疼，不帶技能書（書留給小鬼與石像）。
  'slag-bat': {
    name: '熔渣蝙蝠',
    behaviour: 'aggressive',
    maxHp: 130,
    attack: 34,
    defense: 8,
    hit: 38,
    dodge: 26,
    magicResist: 5,
    attackIntervalMs: 1400,
    exp: 28,
    reputation: 3,
    moveSpeed: 5,
    sightRange: 7,
    leashRange: 14,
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
        { itemId: 'slag-bow', ratio: 0.8 },
        { itemId: 'ember-scepter', ratio: 1.6 },
        { itemId: 'slag-hauberk', ratio: 1 },
        { itemId: 'ember-silk-robe', ratio: 1 },
        { itemId: 'greater-hp-potion', ratio: 1.6 },
        { itemId: 'clinging-arrow', quantity: 8 },
        { itemId: 'weapon-enhance-scroll', ratio: 0.6 },
        { itemId: 'armor-enhance-scroll', ratio: 0.6 },
        { itemId: 'blaze-weapon-scroll', ratio: 0.6 },
        { itemId: 'blaze-armor-scroll', ratio: 0.6 },
      ],
      gold: { min: 14, max: 26, chance: 1 },
    },
  },
  'slag-golem': {
    name: '熔渣石像',
    behaviour: 'aggressive',
    maxHp: 420,
    attack: 54,
    defense: 20,
    hit: 35,
    dodge: 2,
    magicResist: 8,
    statusImmune: ['sleep'],
    seesThroughStealth: true,
    attackIntervalMs: 3000,
    exp: 92,
    reputation: 4,
    moveSpeed: 2.5,
    sightRange: 5,
    leashRange: 10,
    respawnMs: 90_000,
    loot: {
      entries: [
        { itemId: 'slag-whirl', ratio: 0.9 },
        { itemId: 'slag-lampstaff', ratio: 1.5 },
        { itemId: 'golem-core', ratio: 2.4 },
        { itemId: 'magma-axe', ratio: 1.35 },
        { itemId: 'slag-mail', ratio: 1.35 },
        { itemId: 'ember-essence', ratio: 0.6 },
        { itemId: 'slag-knives', ratio: 0.65 },
        { itemId: 'ember-silk-robe', ratio: 1 },
        { itemId: 'slag-hauberk', ratio: 1 },
        { itemId: 'ember-hood', ratio: 1.15 },
        { itemId: 'ember-gloves', ratio: 1.15 },
        { itemId: 'ember-boots', ratio: 1.15 },
        { itemId: 'cinder-blade', ratio: 1.35 },
        { itemId: 'magma-mace', ratio: 1.35 },
        { itemId: 'slag-bow', ratio: 1.2 },
        { itemId: 'ember-scepter', ratio: 1.6 },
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
  // 首領：怪物種類加 boss 欄位，掉寶表標 boss（只有它能放史詩）；被動，不去追人，要玩家上門挑戰。
  // 重生間隔第一區 8 分鐘、每區加 1 分鐘；追擊範圍不小於同區最大一般怪追擊範圍的 1.5 倍。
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
    exp: 8,
    reputation: 25,
    moveSpeed: 3,
    sightRange: 0,
    boss: { respawnMs: 480_000, leashRange: 18, seesThroughStealth: true, statusImmune: bossImmunities },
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
    exp: 90,
    reputation: 40,
    moveSpeed: 4,
    sightRange: 0,
    boss: { respawnMs: 540_000, leashRange: 21, seesThroughStealth: true, statusImmune: bossImmunities },
    loot: {
      boss: true,
      entries: [
        { itemId: 'packlord-maul', ratio: 1.5 },
        { itemId: 'packlord-plate', ratio: 1.15 },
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
    attack: 60,
    defense: 4,
    hit: 40,
    dodge: 2,
    magicResist: 10,
    attackIntervalMs: 3000,
    exp: 600,
    reputation: 60,
    moveSpeed: 2.5,
    sightRange: 0,
    boss: { respawnMs: 600_000, leashRange: 24, seesThroughStealth: true, statusImmune: bossImmunities },
    spells: [
      {
        skill: { name: '熔鐵崩震', description: '巨像震裂腳下的地面，周圍三格內熔鐵炸開（前搖 2 秒，走出去就躲得掉；沉默可以打斷）', mpCost: 0, cooldownMs: 0, castMs: 2000, spell: true, shape: { kind: 'self-circle', radius: 3, maxTargets: 4 }, effect: { kind: 'magic-damage', power: 60 } },
        chance: 0.5,
        cooldownMs: 15_000,
      },
      {
        skill: { name: '鐵足踐踏', description: '巨像抬腳踩下，貼身一格內的人都被踩中，沒有前搖', mpCost: 0, cooldownMs: 0, shape: { kind: 'self-circle', radius: 1, maxTargets: 3 }, effect: { kind: 'strike', damageMultiplier: 1.3, hitBonus: 10 } },
        chance: 0.4,
        cooldownMs: 8000,
      },
    ],
    loot: {
      boss: true,
      entries: [
        { itemId: 'slag-maul', ratio: 1.55 },
        { itemId: 'ember-plate', ratio: 1.55 },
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
  ...ferryMonsterKinds,
  ...keepMonsterKinds,
}

export const monsterKinds: MonsterKinds = { ...originalKinds, ...wildlife(originalKinds), ...coastMonsterKinds }
