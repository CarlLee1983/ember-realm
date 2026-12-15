/** 死亡分級（見 GLOSSARY「死亡分級」）：安全、一般、危險。 */
export type DeathGrade = 'safe' | 'normal' | 'danger'

export const deathGrades: readonly DeathGrade[] = ['safe', 'normal', 'danger']

/** 分級對死亡懲罰的倍率：乘在基準比例與基準機率上，沒有第二套公式。 */
export interface GradeRule {
  /** 乘在 expLossFraction 上。 */
  readonly expLoss: number
  /** 乘在 gearDropChance 上。 */
  readonly gearDrop: number
}

/** 經驗復原（見 GLOSSARY「復原紀錄」）：紀錄上限、期限與價格。 */
export interface RecoveryRules {
  /** 最多保留幾筆；第 N+1 筆進來時最舊的被丟掉。 */
  readonly maxRecords: number
  /** 紀錄的期限（遊戲時間，毫秒）；離線與關掉遊戲的時間不流逝。 */
  readonly durationMs: number
  /** 每點經驗的復原單價，以死亡時的等級查（取 fromLevel 不超過該等級的最後一段）；價格 = 向上取整（損失經驗 × 單價）。 */
  readonly pricePerExp: readonly { readonly fromLevel: number; readonly price: number }[]
}

/** 死亡懲罰的規則數值（見 GLOSSARY「死亡懲罰」）；公式形狀在 src/core/death.ts，平衡調整只改這裡。 */
export interface DeathRules {
  /** 一般區扣掉「目前等級升下一級所需經驗」的這個比例。 */
  readonly expLossFraction: number
  /** 一般區每次死亡有這個機率讓一件身上裝備掉落（休閒模式不會）。 */
  readonly gearDropChance: number
  /** 掉落的裝備在地上停留多久；比一般掉落物長，給玩家回頭撿的時間。 */
  readonly gearLifetimeMs: number
  /** 死亡當下等級在這個值以下（含）時完全豁免：不扣經驗、不掉裝備、不留復原紀錄。 */
  readonly exemptLevel: number
  readonly grades: Readonly<Record<DeathGrade, GradeRule>>
  readonly recovery: RecoveryRules
}

/**
 * 單價從 1 級每點經驗 0.33 金幣逐級遞減到 28 級的 0.075，之後沿用：下降得比經驗曲線的成長慢，
 * 同樣比例的損失下等級越高總價越高（內容測試強制）。起點是各區每點經驗平均金幣的約一半，最終曲線由經濟階段定案。
 */
const pricePerExp = Array.from({ length: 28 }, (_, index) => ({ fromLevel: index + 1, price: Math.round(0.33 * (0.075 / 0.33) ** (index / 27) * 1000) / 1000 }))

export const deathRules: DeathRules = {
  expLossFraction: 0.1,
  gearDropChance: 0.05,
  gearLifetimeMs: 300_000,
  exemptLevel: 10,
  grades: {
    safe: { expLoss: 0, gearDrop: 0 },
    normal: { expLoss: 1, gearDrop: 1 },
    danger: { expLoss: 2, gearDrop: 2 },
  },
  recovery: { maxRecords: 3, durationMs: 7_200_000, pricePerExp },
}
