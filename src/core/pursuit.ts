import type { CharacterState } from './character'
import { weaponProfile } from './equipment'
import { playerAttack } from './firing'
import { tileOf } from './map'
import type { MonsterState } from './monsters'
import { canFire, canStrike, chase, chaseInRange } from './movement'
import { emit, type Session } from './session'
import { canSee } from './sight'

/**
 * 玩家追擊選定的怪物這一步：在射程內就出手（間隔到了才打），否則往目標走。
 * 近戰走到相鄰；遠程走到路徑上第一個「射程內而且看得到」的格子，路徑上沒有這樣的格子就中斷追擊。
 */
export function pursue(s: Session, state: CharacterState, monster: MonsterState, distance: () => number): CharacterState {
  const { range } = weaponProfile(s.inventory, s.gear)
  const melee = range <= 1
  if (melee ? canStrike(s.map, s.player, monster.position) : canFire(s.map, s.player, monster.position, range)) {
    return s.timeMs >= s.nextAttackAt ? playerAttack(s, state, monster) : state
  }
  if (melee) {
    s.player = chase(s.pathfinder, s.player, tileOf(monster.position), distance())
    return state
  }
  const approach = chaseInRange(s.pathfinder, s.player, tileOf(monster.position), distance(), tile => canSee(s.map, tile, monster.position, range))
  s.player = approach.mover
  if (!approach.reachable) {
    s.target = null
    emit(s, { type: 'attack-stopped', reason: 'out-of-range' })
  }
  return state
}
