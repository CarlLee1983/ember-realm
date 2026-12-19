import { castSkill } from './abilities'
import type { CharacterState } from './character'
import { playerWeapon } from './form-gear'
import { attackReachTile, canAttackFrom, playerAttack, skillPlan } from './firing'
import { tileOf } from './map'
import type { MonsterState } from './monsters'
import { canFire, canStrike, chase, chaseInRange } from './movement'
import { clearPendingSkill, emit, type Session } from './session'

/** 走到射程內或受擊硬直結束後，重驗並施放待放技能；放不出來（資源或武器變了）就中斷並說明原因。 */
export function castPending(s: Session, state: CharacterState, skillId: string): CharacterState {
  const monsterId = s.pendingSkill?.monsterId
  clearPendingSkill(s)
  const skill = s.skills[skillId]
  if (!skill) return state
  const cast = castSkill(s, state, skillId, skill, undefined, monsterId)
  if (cast.ok) return s.character ?? state
  emit(s, { type: 'attack-stopped', reason: cast.reason })
  return state
}

/**
 * 玩家追擊選定的怪物這一步：在射程內就出手，否則往目標走。有等著施放的技能（pendingSkill）時射程用技能的、到了先施放；
 * 沒有就用手上武器的射程打普通攻擊（間隔到了才打）。
 * 近戰走到相鄰；遠程走到路徑上第一個「射程內而且看得到」的格子，路徑上沒有這樣的格子就中斷追擊。
 */
export function pursue(s: Session, state: CharacterState, monster: MonsterState, distance: () => number): CharacterState {
  const pending = s.pendingSkill?.skillId ?? null
  const skill = pending === null ? undefined : s.skills[pending]
  const { range } = skill ? skillPlan(s, skill) : playerWeapon(s)
  // 有硬直的戰鬥可在暫停期間換招或卸弓，續走前須用當下射程驗證路徑。
  if (s.hitReactions && s.pursuitRange !== range) {
    if (s.player.chaseGoal) s.player = { ...s.player, route: [], chaseGoal: null }
    s.pursuitRange = range
  }
  const melee = range <= 1
  const canAttack = canAttackFrom(s, s.player.position)
  if (canAttack && (melee ? canStrike(s.map, s.player, monster.position) : canFire(s.map, s.player, monster.position, range))) {
    if (pending !== null) return castPending(s, state, pending)
    return s.timeMs >= s.nextAttackAt ? playerAttack(s, state, monster) : state
  }
  if (melee && canAttack) {
    s.player = chase(s.pathfinder, s.player, tileOf(monster.position), distance())
    return state
  }
  const approach = chaseInRange(s.pathfinder, s.player, tileOf(monster.position), distance(), attackReachTile(s, monster.position, range))
  s.player = approach.mover
  if (!approach.reachable) {
    if (s.pendingSkill?.monsterId === undefined) s.target = null
    clearPendingSkill(s)
    emit(s, { type: 'attack-stopped', reason: 'out-of-range' })
  }
  return state
}
