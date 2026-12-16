import { priceAt } from '../data/prices'
import type { ReputationRules, ReputationTier, TierRule } from '../data/reputation'

export interface ReputationHolder {
  readonly reputation: number
}

/** 聲望級：高於上門檻受敬重、0 到上門檻（含）平凡、負數惡名。 */
export function reputationTier(rules: ReputationRules, value: number): ReputationTier {
  if (value > rules.respectedAbove) return 'respected'
  return value >= 0 ? 'neutral' : 'infamous'
}

export function tierRule(rules: ReputationRules, value: number): TierRule {
  return rules.tiers[reputationTier(rules, value)]
}

export interface ReputationChange<T> {
  readonly state: T
  /** 數值確實改變才有；已在上下限而不變時為 null（不發事件）。 */
  readonly change: { readonly delta: number; readonly value: number; readonly tier: ReputationTier; readonly tierChanged: boolean } | null
}

/** 加減聲望，夾在正負上限之間；delta 是實際的變化量（夾住後）。 */
export function adjustReputation<T extends ReputationHolder>(state: T, rules: ReputationRules, amount: number): ReputationChange<T> {
  const value = Math.max(-rules.limit, Math.min(rules.limit, state.reputation + amount))
  if (value === state.reputation) return { state, change: null }
  const tier = reputationTier(rules, value)
  return { state: { ...state, reputation: value }, change: { delta: value - state.reputation, value, tier, tierChanged: tier !== reputationTier(rules, state.reputation) } }
}

/** 贖罪的現價（最高等級 × 每級價格）、步長與是否能贖；聲望已在平凡上緣或以上時不能。 */
export function atoneOffer(rules: ReputationRules, { highestLevel, reputation }: { readonly highestLevel: number; readonly reputation: number }): { readonly price: number; readonly step: number; readonly available: boolean } {
  return { price: priceAt(rules.atone.prices, highestLevel), step: rules.atone.step, available: reputation < rules.respectedAbove }
}

/** 商人買賣價的倍率（購買、賣出）；聲望級決定，倉庫管理員與祭司不用。 */
export function priceFactors(rules: ReputationRules, value: number): { readonly buy: number; readonly sell: number } {
  const { buyPrice, sellPrice } = tierRule(rules, value)
  return { buy: buyPrice, sell: sellPrice }
}

/** 乘出整數價格前先去掉浮點誤差（30 × 0.9 之類不該多出尾數而被進位）。 */
export const scaled = (price: number, factor: number): number => Number((price * factor).toFixed(6))
