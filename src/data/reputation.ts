/** 聲望級（見 GLOSSARY「聲望」）：受敬重、平凡、惡名。由數值推導，不存檔。 */
export type ReputationTier = 'respected' | 'neutral' | 'infamous'

export const reputationTiers: readonly ReputationTier[] = ['respected', 'neutral', 'infamous']

/** 各級對死亡與商人的影響：全是乘在既有基準上的倍率。 */
export interface TierRule {
  /** 乘在死亡掉裝機率上（不影響經驗損失）。 */
  readonly gearDrop: number
  /** 乘在商人的購買價上（算完基準加每級加價後，向上取整、至少 1）。 */
  readonly buyPrice: number
  /** 乘在商人的賣出價上（基準價乘賣出比例後，向下取整）。 */
  readonly sellPrice: number
}

export interface ReputationRules {
  /** 數值夾在正負 limit 之間。 */
  readonly limit: number
  /** 高於這個值是受敬重；0 到這個值（含）是平凡；負數是惡名。 */
  readonly respectedAbove: number
  readonly tiers: Readonly<Record<ReputationTier, TierRule>>
  /** 祭司的贖罪：每次付費補 step 點聲望，價格 = 最高等級 × pricePerLevel 金幣；最多補到平凡上緣（respectedAbove）。 */
  readonly atone: { readonly step: number; readonly pricePerLevel: number }
}

export const reputationRules: ReputationRules = {
  limit: 32_767,
  respectedAbove: 500,
  tiers: {
    respected: { gearDrop: 0.5, buyPrice: 0.9, sellPrice: 1.1 },
    neutral: { gearDrop: 1, buyPrice: 1, sellPrice: 1 },
    infamous: { gearDrop: 2, buyPrice: 1.2, sellPrice: 0.8 },
  },
  atone: { step: 100, pricePerLevel: 60 },
}
