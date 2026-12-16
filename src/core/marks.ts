import type { MarkGain } from '../data/skills'
import type { HarmfulStatus } from '../data/status'
import type { CombatStats } from './combat'
import { statusImmuneOf, type MonsterState } from './monsters'
import { dissolve, stacksOf, strengthOf } from './status'
import { emit, type Session } from './session'
import { inflictOnMonster } from './status-effects'

/** 命中而且沒死的怪物掛上一組標記；怪物資料的免疫清單擋得掉，其餘一律掛上（不取亂數）。 */
export function applyMarks(s: Session, monster: MonsterState, marks: readonly MarkGain[]): MonsterState {
  return marks.reduce((current, mark) => (statusImmuneOf(current.kindData).includes(mark.status) ? current : inflictOnMonster(s, current, mark.status, mark.strength ?? 0, mark.durationMs, mark.maxStacks, mark.stacks)), monster)
}

/** 烙痕讓怪物多受的傷害：每層強度是增傷的百分點，無條件四捨五入；沒有烙痕原數不變。 */
export function brandedDamage(monster: MonsterState, damage: number): number {
  return Math.round((damage * (100 + strengthOf(monster.status, 'brand'))) / 100)
}

/** 怪物被減防之後的防守數值：防禦減少減防的百分比（無條件進位到整數）；沒有減防就是怪物資料本身。 */
export function defenderOf(monster: MonsterState): CombatStats {
  const percent = strengthOf(monster.status, 'defense-down')
  const { kindData } = monster
  return percent === 0 ? kindData : { ...kindData, defense: Math.max(0, Math.round((kindData.defense * (100 - percent)) / 100)) }
}

/** 引爆：把怪物身上的這個狀態整個消耗掉（發結束事件）；回傳消耗前的層數與消耗後的怪物，沒有這個狀態層數為 0、怪物不變。 */
export function consume(s: Session, monster: MonsterState, status: HarmfulStatus): { readonly stacks: number; readonly monster: MonsterState } {
  const stacks = stacksOf(monster.status, status)
  if (stacks === 0) return { stacks, monster }
  emit(s, { type: 'status-ended', target: { kind: 'monster', id: monster.id }, status })
  return { stacks, monster: { ...monster, status: dissolve(monster.status, status, s.timeMs) } }
}
