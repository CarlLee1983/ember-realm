import type { LootTable } from './loot'

/** 被動怪只有被攻擊才反擊；主動怪看到玩家（見 sightRange）就追上去。見 GLOSSARY。 */
export type MonsterBehaviour = 'passive' | 'aggressive'

export interface MonsterKind {
  readonly name: string
  readonly behaviour: MonsterBehaviour
  readonly maxHp: number
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
  readonly attackIntervalMs: number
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

/** 怪物種類；鍵是生成點（地圖資料）引用的 id。數值與掉寶都是佔位，平衡在 ticket 13 調整。 */
export const monsterKinds: MonsterKinds = {
  // 新手區：被動怪。
  'ash-beetle': {
    name: '灰燼甲蟲',
    behaviour: 'passive',
    maxHp: 30,
    attack: 8,
    defense: 2,
    hit: 15,
    dodge: 5,
    attackIntervalMs: 2000,
    exp: 12,
    moveSpeed: 3,
    sightRange: 0,
    leashRange: 12,
    respawnMs: 45_000,
    // 佔位：甲殼與金幣必掉，讓 E2E 不必靠運氣；其餘數字在 ticket 13 調整。
    loot: {
      entries: [
        { itemId: 'ash-shell', chance: 1 },
        { itemId: 'rusty-sword', chance: 0.1 },
        { itemId: 'leather-vest', chance: 0.1 },
        { itemId: 'cinder-blade', chance: 0.02 },
        { itemId: 'ember-plate', chance: 0.005 },
      ],
      gold: { min: 2, max: 6, chance: 1 },
    },
  },
  'ember-moth': {
    name: '餘燼飛蛾',
    behaviour: 'passive',
    maxHp: 24,
    attack: 9,
    defense: 1,
    hit: 20,
    dodge: 12,
    attackIntervalMs: 1600,
    exp: 14,
    moveSpeed: 4,
    sightRange: 0,
    leashRange: 12,
    respawnMs: 45_000,
    loot: {
      entries: [
        { itemId: 'moth-dust', chance: 0.8 },
        { itemId: 'rusty-sword', chance: 0.06 },
        { itemId: 'leather-vest', chance: 0.06 },
        { itemId: 'hp-potion', chance: 0.05 },
      ],
      gold: { min: 3, max: 8, chance: 0.9 },
    },
  },
  // 野外深處：主動怪。
  'ash-wolf': {
    name: '灰燼野狼',
    behaviour: 'aggressive',
    maxHp: 55,
    attack: 14,
    defense: 4,
    hit: 25,
    dodge: 10,
    attackIntervalMs: 1500,
    exp: 28,
    moveSpeed: 4.5,
    sightRange: 6,
    leashRange: 14,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'wolf-pelt', chance: 0.9 },
        { itemId: 'iron-sword', chance: 0.08 },
        { itemId: 'leather-vest', chance: 0.08 },
        { itemId: 'hp-potion', chance: 0.1 },
      ],
      gold: { min: 5, max: 12, chance: 0.9 },
    },
  },
  'cinder-boar': {
    name: '焦炭野豬',
    behaviour: 'aggressive',
    maxHp: 90,
    attack: 20,
    defense: 8,
    hit: 20,
    dodge: 4,
    attackIntervalMs: 2200,
    exp: 45,
    moveSpeed: 3.5,
    sightRange: 5,
    leashRange: 12,
    respawnMs: 60_000,
    loot: {
      entries: [
        { itemId: 'boar-tusk', chance: 0.8 },
        { itemId: 'iron-sword', chance: 0.08 },
        { itemId: 'scale-armor', chance: 0.08 },
        { itemId: 'cinder-blade', chance: 0.03 },
        { itemId: 'mp-potion', chance: 0.1 },
      ],
      gold: { min: 8, max: 18, chance: 0.9 },
    },
  },
  // 地城：更強的主動怪，掉寶更好。
  'magma-imp': {
    name: '熔岩小鬼',
    behaviour: 'aggressive',
    maxHp: 120,
    attack: 28,
    defense: 10,
    hit: 40,
    dodge: 20,
    attackIntervalMs: 1600,
    exp: 80,
    moveSpeed: 4,
    sightRange: 7,
    leashRange: 16,
    respawnMs: 75_000,
    loot: {
      entries: [
        { itemId: 'imp-horn', chance: 0.7 },
        { itemId: 'scale-armor', chance: 0.1 },
        { itemId: 'cinder-blade', chance: 0.06 },
        { itemId: 'magma-axe', chance: 0.04 },
        { itemId: 'ember-plate', chance: 0.01 },
        { itemId: 'hp-potion', chance: 0.15 },
        { itemId: 'mp-potion', chance: 0.15 },
      ],
      gold: { min: 20, max: 40, chance: 1 },
    },
  },
  'slag-golem': {
    name: '熔渣石像',
    behaviour: 'aggressive',
    maxHp: 260,
    attack: 38,
    defense: 20,
    hit: 35,
    dodge: 2,
    attackIntervalMs: 3000,
    exp: 150,
    moveSpeed: 2.5,
    sightRange: 5,
    leashRange: 10,
    respawnMs: 90_000,
    loot: {
      entries: [
        { itemId: 'golem-core', chance: 0.7 },
        { itemId: 'slag-mail', chance: 0.08 },
        { itemId: 'magma-axe', chance: 0.08 },
        { itemId: 'cinder-blade', chance: 0.1 },
        { itemId: 'ember-plate', chance: 0.03 },
      ],
      gold: { min: 35, max: 70, chance: 1 },
    },
  },
}
