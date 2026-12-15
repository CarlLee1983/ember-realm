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
 * 每點經驗的復原單價，逐級一格（死亡時等級 1 到 28，之後沿用最後一格）。價格 = 損失 × 單價，目標是一次一般損失
 * （死亡時等級升下一級所需經驗的 10%）的價格約等於該區 10 分鐘的金幣收入：錨點是 balance-bot 在預設倍率下量到的
 * 各區每分鐘金幣收入（近野外約 707、野外深處約 1,373、地城約 1,423），取各區中段等級（11、17、25）的價格約 7,070、13,730、14,230，
 * 錨點之間取對數內插、11 級以下與 25 級以上各以每級約 12%、3% 外推，再除以該級損失量得到單價。因為價格本身隨等級單調上升，
 * 同樣比例的損失下等級越高總價越高（內容測試強制）；收入與升級所需經驗改動時，重算這張表，窗口由平衡測試把關。
 */
const pricePerExp = [15.1757,13.5974,12.182,10.915,9.7812,8.763,7.8523,7.0352,6.3037,5.6483,5.0608,4.5224,4.041,3.6109,3.2267,2.8833,2.5764,2.0704,1.6637,1.337,1.0744,0.8633,0.6938,0.5575,0.448,0.3691,0.3042,0.2506].map((price, index) => ({ fromLevel: index + 1, price }))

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
