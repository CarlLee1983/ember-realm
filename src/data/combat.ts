/** 命中與傷害公式的係數；公式形狀在 src/core/combat.ts，平衡調整（ticket 13）只改這裡。 */
export const combatCoefficients = {
  /** 命中率 = 基底 + (命中 − 迴避) × 每點係數，再夾在上下限之間。 */
  hitChanceBase: 0.7,
  hitChancePerPoint: 0.01,
  hitChanceMin: 0.05,
  hitChanceMax: 0.95,
  /** 傷害 = 攻擊 − 防禦，再加上 ±此值的整數亂數，最少 1。 */
  damageSpread: 2,
  minDamage: 1,
} as const

/** 自然回復：最後一次出手（命中或未命中）後經過 delayMs 才開始，之後每 intervalMs 回復一次。 */
export const regenRules = {
  delayMs: 5000,
  intervalMs: 1000,
  hpPerCon: 0.5,
  mpPerInt: 0.5,
  /** 站在安全區（城鎮）時每次回復的量是平常的幾倍。 */
  safeZoneMultiplier: 3,
} as const
