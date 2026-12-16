import type { EnhanceClass } from './equipment'
import type { BonusKey } from './items'

/** 每一階強化給的加成：加在哪個數值鍵、加多少。 */
export interface EnhanceBonus {
  readonly key: BonusKey
  readonly amount: number
}

export interface EnhanceClassRules {
  /** 安全線：目標階不超過它時強化必定成功；道具資料的 safeLevel 可以覆寫。 */
  readonly safeLevel: number
  readonly perLevel: EnhanceBonus
  /** 個別武器類型（鍵是武器類型 id）覆寫每階給哪一項。 */
  readonly weaponTypeBonus?: Readonly<Record<string, EnhanceBonus>>
}

export interface EnhancementData {
  /** 強化階上限。 */
  readonly maxLevel: number
  readonly classes: Readonly<Record<EnhanceClass, EnhanceClassRules>>
  /** 超過安全線時，目標階對應的成功率；兩個類別共用，各自從自己的安全線之後開始用。 */
  readonly successRates: Readonly<Record<number, number>>
  /** 熾燃卷軸成功時加 1、2、3 階的權重（依序）。 */
  readonly blazeWeights: readonly number[]
}

/** 強化資料的初始建議值（由平衡測試與試玩調整）：武器安全線 6 來自天堂經典版官方指南，防具安全線與成功率、熾燃分布是 Ember 自訂。 */
export const enhancementData: EnhancementData = {
  maxLevel: 10,
  classes: {
    weapon: { safeLevel: 6, perLevel: { key: 'weaponAttack', amount: 1 }, weaponTypeBonus: { staff: { key: 'magicDamage', amount: 1 } } },
    armor: { safeLevel: 4, perLevel: { key: 'defense', amount: 1 } },
  },
  successRates: { 5: 0.6, 6: 0.5, 7: 0.45, 8: 0.35, 9: 0.25, 10: 0.15 },
  blazeWeights: [1, 1, 1],
}
