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
}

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
}
