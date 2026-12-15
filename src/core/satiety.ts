import { satietyRules } from '../data/satiety'
import type { CharacterState } from './character'
import { emit, type Session } from './session'

export const isLowSatiety = (value: number): boolean => value < satietyRules.lowBelow

/** 遊戲時間每步長累積；每滿一個間隔掉 1 點，降到 0 停住。往下越過門檻時發出 satiety-low 一次。 */
export function tickSatiety(s: Session, state: CharacterState, elapsedMs: number): CharacterState {
  s.satietyClockMs += elapsedMs
  const lost = Math.floor(s.satietyClockMs / satietyRules.drainIntervalMs)
  if (lost === 0) return state
  s.satietyClockMs -= lost * satietyRules.drainIntervalMs
  const satiety = Math.max(0, state.satiety - lost)
  if (satiety === state.satiety) return state
  if (!isLowSatiety(state.satiety) && isLowSatiety(satiety)) emit(s, { type: 'satiety-low', satiety })
  return { ...state, satiety }
}

/** 死亡重生：低於門檻就補到門檻之上一點，已在門檻以上不動。 */
export function satietyAfterRespawn(satiety: number): number {
  return isLowSatiety(satiety) ? satietyRules.respawnAt : satiety
}
