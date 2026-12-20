import type { PriceTable } from './prices'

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
  readonly pricePerExp: PriceTable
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
 * 每點經驗的復原單價，依死亡時等級查的階梯表，段起點對齊練功區表（見 prices.ts 的 PriceTable）。目標是一次一般損失
 * （死亡時等級升下一級所需經驗的 10%）的價格約等於該區 10 分鐘的金幣收入：錨點是 balance-bot 在預設倍率下量到的各區每分鐘金幣收入
 * （近野外約 657、野外深處約 1,285、地城約 1,357、鏽蝕荒原約 1,678、熄火礦坑約 2,577），取各區中段等級（3、8、13、18、24）的價格再除以該級損失量。
 * 前兩區（1 到 5、5 到 10 級）整段在豁免等級以內，不會有損失，這兩段依同一規則算好備用（豁免等級調低時才用得到），窗口只量地城這一段。
 * 同一區內單價固定，所以區內等級越高總價越高、跨區時單價下降（收入隨區倍增得更慢，經驗需求更快）；收入與升級所需經驗改動時重算這張表，
 * 窗口由平衡測試把關，不由資料自己宣稱。
 */
const pricePerExp: PriceTable = [
  { fromLevel: 1, price: 28 },
  { fromLevel: 5, price: 18 },
  { fromLevel: 10, price: 6.2 },
  { fromLevel: 15, price: 2.5 },
  { fromLevel: 21, price: 1 },
  { fromLevel: 27, price: 0.35 },
  { fromLevel: 34, price: 0.15 },
  { fromLevel: 41, price: 0.14 },
  { fromLevel: 50, price: 0.055 },
  { fromLevel: 55, price: 0.044 },
  { fromLevel: 60, price: 0.035 },
  { fromLevel: 65, price: 0.03 },
]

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
