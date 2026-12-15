/** 飽食度規則（見 GLOSSARY「飽食度」）：隨遊戲時間下降，低於門檻就停止 HP 與 MP 的自然回復；不會餓死，也不影響攻擊或技能。 */
export const satietyRules = {
  max: 1000,
  /** 嚴格小於這個值才算「低於門檻」（上限的 17%）。 */
  lowBelow: 170,
  /** 每過這麼久（遊戲時間）掉 1 點；不受經驗、金幣、掉寶倍率影響。 */
  drainIntervalMs: 3000,
  /** 死亡重生時若低於門檻，補到這個值（門檻加上限的 5%）。 */
  respawnAt: 220,
} as const
