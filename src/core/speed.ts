import { speedRules } from '../data/status'

export function enablesRunning(group?: string): boolean {
  return group === 'haste' || group === 'class-haste'
}

/** 速度通道的總和（百分點，加速為正、減速為負）夾在資料給的上下限內，換算成速度倍率（1 是原速）。 */
export function speedMultiplier(sumPercent: number): number {
  return 1 + Math.min(speedRules.maxPercent, Math.max(speedRules.minPercent, sumPercent)) / 100
}

/** 套用速度通道後的出手或移動間隔（毫秒，四捨五入）：基準間隔 ÷ (1 + 總和)。 */
export function scaledInterval(baseMs: number, sumPercent: number): number {
  return Math.round(baseMs / speedMultiplier(sumPercent))
}
