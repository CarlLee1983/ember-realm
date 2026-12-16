import { mercenaryKinds } from './mercenaries'

/** 玩家死亡時同伴的處置：dismiss 解散（召喚物），keep 保留並在重生點出現（雇用的傭兵）。 */
export type OwnerDeathPolicy = 'dismiss' | 'keep'

/** 同伴的強度參數（召喚傳施放者等級）每多一點，各項數值增加的量。 */
export interface CompanionGrowth {
  readonly hp: number
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
}

/** 同伴種類（見 GLOSSARY「同伴」）：數值是強度為 0 時的基礎值，實際數值 = 基礎值 + 係數 × 強度；邏輯以英文 id 為鍵，名稱只放這裡。 */
export interface CompanionKind {
  readonly name: string
  readonly maxHp: number
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
  readonly attackIntervalMs: number
  /** 移動速度，單位為格／秒。 */
  readonly moveSpeed: number
  /** 視野（格，切比雪夫）：自動攻擊只看這個範圍內正在打玩家或同伴的怪。 */
  readonly sightRange: number
  /** 追擊上限（格）：目標離玩家超過這個距離就放棄，回到跟隨。 */
  readonly leashRange: number
  /** 射程（格）；沒給是 1（貼身近戰），大於 1 是遠程。 */
  readonly range?: number
  /** 美術借用的怪物種類 id（src/data/art.ts 的 monsterArt 鍵）；之後有自己的圖再換。 */
  readonly art: string
  /** 佔用名額的格數。 */
  readonly slots: number
  readonly onOwnerDeath: OwnerDeathPolicy
  readonly growth: CompanionGrowth
}

export type CompanionKinds = Readonly<Record<string, CompanionKind>>

/** 同伴行為與回復的規則；距離都是切比雪夫格數。 */
export interface CompanionRules {
  /** 跟隨時離玩家這個距離以內就不再靠近。 */
  readonly followDistance: number
  /** 離玩家超過這個距離（或走不到）就直接出現在玩家旁。 */
  readonly teleportDistance: number
  /** 出現與瞬移時，在玩家周圍這個半徑內找最近的空格。 */
  readonly spawnSearchRadius: number
  /** 站在安全區內每隔多久回復一次。 */
  readonly regenIntervalMs: number
  /** 每次回復最大 HP 的百分比（無條件捨去，至少 1）。 */
  readonly regenPercent: number
}

/** 名額表的一段：角色等級到 fromLevel 起的基本名額。 */
export interface CompanionSlotStep {
  readonly fromLevel: number
  readonly slots: number
}

/** 名額規則（見 GLOSSARY「名額」）：基本名額依角色等級查表，加上職業與統御的加成後夾在 hardCap 以內。 */
export interface CompanionSlotRules {
  readonly table: readonly CompanionSlotStep[]
  readonly hardCap: number
}

export const companionRules: CompanionRules = {
  followDistance: 2,
  teleportDistance: 12,
  spawnSearchRadius: 3,
  regenIntervalMs: 5000,
  regenPercent: 5,
}

export const companionSlotRules: CompanionSlotRules = {
  table: [
    { fromLevel: 1, slots: 1 },
    { fromLevel: 15, slots: 2 },
    { fromLevel: 30, slots: 3 },
    { fromLevel: 45, slots: 4 },
    { fromLevel: 70, slots: 5 },
  ],
  hardCap: 8,
}

/**
 * 同伴種類：召喚物加上傭兵（`mercenaryKinds`）；召喚物的數值都是初始建議（以施放者等級為強度），由平衡測試與試玩調整。強度目標：燼焰靈約同區普通怪 HP 五成、攻擊四成，
 * 灰燼僕從每隻約 HP 四成、攻擊三成，爐心幽魂約 HP 兩倍、攻擊一點二倍；燈靈（執燈者）是射程 4 的弱遠程同伴，比燼焰靈脆、攻擊更低。
 */
export const companionKinds: CompanionKinds = {
  'cinder-wisp': {
    name: '燼焰靈',
    maxHp: 20,
    attack: 4,
    defense: 2,
    hit: 20,
    dodge: 6,
    attackIntervalMs: 1800,
    moveSpeed: 3.5,
    sightRange: 8,
    leashRange: 12,
    art: 'ember-moth',
    slots: 1,
    onOwnerDeath: 'dismiss',
    growth: { hp: 4, attack: 0.8, defense: 0.3, hit: 0.5, dodge: 0.2 },
  },
  'ash-thrall': {
    name: '灰燼僕從',
    maxHp: 16,
    attack: 3,
    defense: 1,
    hit: 18,
    dodge: 4,
    attackIntervalMs: 2000,
    moveSpeed: 3,
    sightRange: 8,
    leashRange: 12,
    art: 'ash-beetle',
    slots: 1,
    onOwnerDeath: 'dismiss',
    growth: { hp: 3, attack: 0.6, defense: 0.25, hit: 0.5, dodge: 0.2 },
  },
  'forge-wraith': {
    name: '爐心幽魂',
    maxHp: 60,
    attack: 10,
    defense: 5,
    hit: 25,
    dodge: 8,
    attackIntervalMs: 1600,
    moveSpeed: 3.5,
    sightRange: 9,
    leashRange: 14,
    art: 'forge-colossus',
    slots: 2,
    onOwnerDeath: 'dismiss',
    growth: { hp: 14, attack: 1.8, defense: 0.6, hit: 0.7, dodge: 0.3 },
  },
  'lamp-wisp': {
    name: '燈靈',
    maxHp: 14,
    attack: 3,
    defense: 1,
    hit: 20,
    dodge: 6,
    attackIntervalMs: 1800,
    moveSpeed: 3.5,
    sightRange: 8,
    leashRange: 12,
    range: 4,
    art: 'slag-bat',
    slots: 1,
    onOwnerDeath: 'dismiss',
    growth: { hp: 3, attack: 0.6, defense: 0.2, hit: 0.5, dodge: 0.2 },
  },
  ...mercenaryKinds,
}
