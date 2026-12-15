import type { Rarity } from './items'

/** 掉寶表的一個道具條目：chance 是 0 到 1 的機率；quantity 是抽中時一次掉幾個（預設 1，不取亂數）。 */
export interface LootEntry {
  readonly itemId: string
  readonly chance: number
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
}

export const lootRules = {
  /** 地上的道具與金幣停留多久才消失。 */
  groundLifetimeMs: 60_000,
  /** 這個稀有度（含）以上的掉落有特別訊息。 */
  notableRarity: 'rare',
} as const satisfies { readonly groundLifetimeMs: number; readonly notableRarity: Rarity }
