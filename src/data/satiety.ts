/** 飽食度規則（見 GLOSSARY「飽食度」）：低於門檻就停止 HP 與 MP 的自然回復；不會餓死，也不影響攻擊或技能。 */
export const satietyRules = {
  max: 1000,
  /** 嚴格小於這個值才算「低於門檻」（上限的 15%）。 */
  lowBelow: 150,
  /** 一般模式每次死亡扣上限的 10%。 */
  deathLoss: 100,
} as const
