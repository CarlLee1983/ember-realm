import type { Breakpoints } from './character'

/** 能施加在目標身上的狀態（見 GLOSSARY「狀態效果」）；順序即畫面顯示順序。 */
export const harmfulStatuses = ['stun', 'bind', 'freeze', 'slow', 'silence', 'sleep', 'dot', 'taunt', 'brand', 'defense-down'] as const
export type HarmfulStatus = (typeof harmfulStatuses)[number]

/** 狀態種類：負面狀態加上護盾（吸收量放在強度上，吸收完就移除）、隱身（只掛在玩家身上，見 stealthRules）、形態（只掛在玩家身上，見 src/data/forms.ts）與連擊層數（只掛在玩家身上，見 comboRules）。 */
export type StatusKind = HarmfulStatus | 'shield' | 'stealth' | 'form' | 'combo'

/** 命中後依機率附帶的狀態（重擊、彈藥與被動技能共用）；機率當基礎成功率，和狀態技能走同一條公式：扣魔法抗性減免與該狀態的抗性，夾在上下限之間；免疫的怪物不取亂數。 */
export interface OnHitStatus {
  readonly status: HarmfulStatus
  /** 0 到 1。 */
  readonly chance: number
  readonly durationMs: number
  /** 同狀態技能的 strength：減速的百分比、持續傷害的傷害。 */
  readonly strength?: number
}

/** 無法行動的狀態：不移動、不攻擊、不施法；同時是「控制」類，結束後有重複被控保護。 */
export const controlStatuses: readonly StatusKind[] = ['stun', 'bind', 'freeze', 'sleep']

/** 首領預設免疫的狀態：無法行動的四種（暈眩、束縛、冰凍、睡眠）；吃減速與持續傷害，沉默也有效（沉默只擋魔法技能）。 */
export const bossImmunities: readonly HarmfulStatus[] = ['stun', 'bind', 'freeze', 'sleep']

/** 狀態規則；公式形狀在 src/core/status.ts，時間與成功率都不隨倍率縮放。 */
export const statusRules = {
  /** 控制結束後，目標不吃同類控制的時間。 */
  controlProtectionMs: 3000,
  /** 持續傷害每隔多久結算一次。 */
  dotIntervalMs: 1000,
  /** 成功率（百分點）的下限與上限。 */
  successMin: 5,
  successMax: 95,
  /** 減速強度（拉長移動與攻擊間隔的百分比）上限，讓速度不會降到 0。 */
  slowMaxPercent: 80,
} as const

/**
 * 速度通道（見 GLOSSARY「速度通道」）：速度修正、減速狀態與（之後的）連擊層數都是同一條加法通道上的百分比（加速為正、減速為負），
 * 出手或移動間隔 = 基準間隔 ÷ (1 + 總和)，總和夾在這兩個值之間。
 */
export const speedRules = {
  minPercent: -50,
  maxPercent: 100,
} as const

/**
 * 連擊層數規則（見 GLOSSARY「連擊層數」）：連擊技成功施放加層並把窗口刷新成 windowMs，窗口內沒再出手就歸零；層數上限 maxStacks；
 * 每層讓攻擊速度加 attackSpeedPerStack 個百分點（走速度通道）。連舞這類被動可以加長窗口、提高上限。
 */
export const comboRules = {
  windowMs: 4000,
  maxStacks: 5,
  attackSpeedPerStack: 3,
} as const

/** 隱身規則：玩家隱身時，看不穿隱身的主動怪只有這個距離（格，切比雪夫）以內才看得到、才不放棄追擊。 */
export const stealthRules = {
  detectRange: 1,
} as const

/** 魔法抗性值對應的減免百分比（階梯，累計）；同一條曲線用在魔法傷害減免與狀態成功率。 */
export const magicResistReductions: Breakpoints = [[1, 3], [2, 6], [3, 9], [4, 12], [5, 15], [6, 18], [7, 21], [8, 24], [10, 30], [12, 36], [14, 42], [16, 48], [18, 54], [20, 60]]

/** 魔法抗性減免的上限（百分比），不會讓魔法完全無效。 */
export const magicResistReductionCap = 60
