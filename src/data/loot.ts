import type { Rarity } from './items'

/**
 * 掉寶表的一個道具條目：機率不手寫，由該道具的稀有度基準機率乘 ratio（比例，預設 1）算出並封頂於 1（見 rarityRules）；
 * quantity 是抽中時一次掉幾個（預設 1，不取亂數）。
 */
export interface LootEntry {
  readonly itemId: string
  readonly ratio?: number
  readonly quantity?: number
}

export interface GoldDrop {
  readonly min: number
  readonly max: number
  readonly chance: number
}

/** 每種怪物各自的掉寶表（見 GLOSSARY「掉寶表」）；金幣是另一條獨立的抽選。 */
export interface LootTable {
  readonly entries: readonly LootEntry[]
  readonly gold?: GoldDrop
  /** 首領種類的掉寶表：只有它能放史詩道具（一般怪的掉寶表放史詩會在開局被擋）。 */
  readonly boss?: true
}

/** 一個稀有度的機率規則：基準機率與條目機率允許的範圍（見 GLOSSARY「稀有度」）。 */
export interface RarityRule {
  /** 條目機率 = min(1, baseChance × 條目比例)。 */
  readonly baseChance: number
  /** 條目機率（1 倍掉寶倍率下、封頂後）必須落在 min（含）到 max 之間；maxInclusive 決定 max 含不含。 */
  readonly band: { readonly min: number; readonly max: number; readonly maxInclusive: boolean }
}

/**
 * 稀有度越高越難掉：基準機率只在這裡定義一次，個別怪物用條目比例微調，沒有保底。
 * 史詩只由首領掉（LootTable.boss），它的基準與機率帶就是「首領史詩」的；帶的上緣乘上最大掉寶倍率（50）仍低於 1，史詩不會變成必掉。
 */
export const rarityRules: Readonly<Record<Rarity, RarityRule>> = {
  common: { baseChance: 0.3, band: { min: 0.1, max: 1, maxInclusive: true } },
  uncommon: { baseChance: 0.05, band: { min: 0.02, max: 0.1, maxInclusive: false } },
  rare: { baseChance: 0.01, band: { min: 0.005, max: 0.02, maxInclusive: false } },
  epic: { baseChance: 0.012, band: { min: 0.006, max: 0.019, maxInclusive: true } },
}

export const lootRules = {
  /** 地上的道具與金幣停留多久才消失。 */
  groundLifetimeMs: 60_000,
  /** 這個稀有度（含）以上的掉落有特別訊息。 */
  notableRarity: 'rare',
} as const satisfies { readonly groundLifetimeMs: number; readonly notableRarity: Rarity }
