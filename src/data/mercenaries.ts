import type { CompanionKind, CompanionKinds } from './companions'

/** 傭兵的定位：近戰（射程 1）或遠程（射程大於 1，射程寫在同伴種類）。 */
export type HireStance = 'melee' | 'ranged'

/**
 * 雇用條目（見 GLOSSARY「傭兵」「契約」）：一個條目就是一個階級，與同伴種類一對一；階級的屬性寫死在同伴種類（不抽亂數），
 * 佔用名額與玩家死亡時的處置也由種類決定，不在這裡重複。tier 是雇用時傳給生成函式的強度參數。
 */
export interface HireEntry {
  /** 引用的同伴種類 id（src/data/companions.ts 的 companionKinds，見 mercenaryKinds）。 */
  readonly kind: string
  readonly stance: HireStance
  readonly tier: number
  /** 最低角色等級；只在雇用或續約當下檢查，降級不影響已雇用的傭兵。 */
  readonly minLevel: number
  /** 金幣價格（聲望價格調整前）；契約一次付清，不隨金幣倍率變動。 */
  readonly price: number
  /** 契約時限（毫秒，遊戲時間）；只在核心推進時間時遞減。 */
  readonly durationMs: number
}

export type HireEntries = Readonly<Record<string, HireEntry>>

export interface HireRules {
  /** 同時最多幾名傭兵（資料硬上限）。 */
  readonly limit: number
}

export const hireRules: HireRules = { limit: 1 }

const keep = { hit: 0, dodge: 0, slots: 1, onOwnerDeath: 'keep', growth: { hp: 0, attack: 0, defense: 0, hit: 0, dodge: 0 } } as const

const mercenary = (base: Pick<CompanionKind, 'name' | 'maxHp' | 'attack' | 'defense' | 'attackIntervalMs' | 'art'> & { readonly hit: number; readonly dodge: number } & Partial<Pick<CompanionKind, 'range' | 'moveSpeed' | 'sightRange' | 'leashRange'>>): CompanionKind => ({
  ...keep,
  moveSpeed: 3.5,
  sightRange: base.range === undefined ? 8 : 9,
  leashRange: base.range === undefined ? 12 : 14,
  ...base,
})

/**
 * 傭兵的同伴種類：強度目標是同階適用練功區普通怪的 HP 一點五倍、
 * 攻擊八成（近戰）或六成（遠程，射程 5）。爐邊刀手以地城改版前鏽劍骷髏的 HP 130 為基準，渡口槍手降低攻擊以保留玩家的輸出比重。
 * 堡壘戟衛與引燈港槍衛貼身護衛，僅追擊主人三格內的敵人。階級強度固定，成長係數全是 0。圖借用現有的怪物圖。
 */
export const mercenaryKinds: CompanionKinds = {
  'merc-hearth-blade': mercenary({ name: '爐邊刀手', maxHp: 195, attack: 16, defense: 8, hit: 30, dodge: 8, attackIntervalMs: 1600, art: 'ember-miner' }),
  'merc-hearth-bow': mercenary({ name: '爐邊弓手', maxHp: 105, attack: 12, defense: 4, hit: 30, dodge: 8, attackIntervalMs: 2000, range: 5, art: 'ash-priest' }),
  'merc-ferry-spear': mercenary({ name: '渡口槍手', maxHp: 690, attack: 34, defense: 15, hit: 45, dodge: 14, attackIntervalMs: 1700, art: 'wind-eroded-soldier' }),
  'merc-ferry-crossbow': mercenary({ name: '渡口弩手', maxHp: 690, attack: 30, defense: 15, hit: 45, dodge: 14, attackIntervalMs: 2100, range: 5, art: 'gale-warlock' }),
  'merc-keep-halberd': mercenary({ name: '堡壘戟衛', maxHp: 1245, attack: 46, sightRange: 3, leashRange: 3, defense: 10, hit: 60, dodge: 16, attackIntervalMs: 1700, art: 'dimlight-knight' }),
  'merc-keep-marksman': mercenary({ name: '堡壘射手', maxHp: 1245, attack: 35, defense: 10, hit: 60, dodge: 16, attackIntervalMs: 2100, range: 5, art: 'gale-warlock' }),
  'merc-port-pike': mercenary({ name: '引燈港槍衛', maxHp: 3345, attack: 94, moveSpeed: 3.1, sightRange: 3, leashRange: 3, defense: 26, hit: 80, dodge: 20, attackIntervalMs: 1650, art: 'dimlight-knight' }),
  'merc-port-arbalist': mercenary({ name: '引燈港弩手', maxHp: 3345, attack: 64, defense: 20, hit: 80, dodge: 20, attackIntervalMs: 2100, range: 5, art: 'gale-warlock' }),
}

const minute = 60_000

/**
 * 四階，每階近戰與遠程各一，各自在一個據點的招募官賣（名單在地圖資料）。
 * 近戰與遠程都按同階適用練功區的收入定價。平衡測試用執燈者基準策略的每分鐘收入換算，檢查契約價格佔該時限收入的 10% 到 20%。
 */
export const hireEntries: HireEntries = {
  'hearth-blade': { kind: 'merc-hearth-blade', stance: 'melee', tier: 1, minLevel: 5, price: 4600, durationMs: 30 * minute },
  'hearth-bow': { kind: 'merc-hearth-bow', stance: 'ranged', tier: 1, minLevel: 5, price: 5300, durationMs: 30 * minute },
  'ferry-spear': { kind: 'merc-ferry-spear', stance: 'melee', tier: 2, minLevel: 18, price: 11400, durationMs: 40 * minute },
  'ferry-crossbow': { kind: 'merc-ferry-crossbow', stance: 'ranged', tier: 2, minLevel: 18, price: 13000, durationMs: 40 * minute },
  'keep-halberd': { kind: 'merc-keep-halberd', stance: 'melee', tier: 3, minLevel: 30, price: 78000, durationMs: 50 * minute },
  'keep-marksman': { kind: 'merc-keep-marksman', stance: 'ranged', tier: 3, minLevel: 30, price: 88000, durationMs: 50 * minute },
  'port-pike': { kind: 'merc-port-pike', stance: 'melee', tier: 4, minLevel: 50, price: 465_000, durationMs: 60 * minute },
  'port-arbalist': { kind: 'merc-port-arbalist', stance: 'ranged', tier: 4, minLevel: 50, price: 495_000, durationMs: 60 * minute },
}
