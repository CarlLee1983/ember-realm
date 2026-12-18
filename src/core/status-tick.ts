import type { CharacterState } from './character'
import { applyHit, resolveIncoming } from './defense'
import { kill } from './fight'
import { damaged } from './monsters'
import { emit, enterCombat, replaceMonster, type Session } from './session'
import { wakeMonster } from './status-effects'
import { dueDamage, expire } from './status'
import { formExpired } from './forms'
import { die } from './travel'

/** 怪物這一步的狀態結算：持續傷害先扣（打死照常給經驗與掉寶、睡眠被叫醒），再處理到期的狀態。 */
function tickMonster(s: Session, state: CharacterState, id: number): CharacterState {
  const monster = s.monsters.find(other => other.id === id)
  if (!monster || monster.status.entries.length === 0) return state
  const due = dueDamage(monster.status, s.timeMs)
  const burned = due.damage > 0 ? wakeMonster(s, damaged({ ...monster, status: due.state }, due.damage)) : monster
  if (burned.hp <= 0) return kill(s, burned, state)
  const expired = expire(burned.status, s.timeMs)
  for (const status of expired.ended) emit(s, { type: 'status-ended', target: { kind: 'monster', id }, status })
  replaceMonster(s, { ...burned, status: expired.state })
  return state
}

/** 玩家這一步的狀態結算：持續傷害走魔法傷害的受擊結算（吃減傷與護盾、不判命中與迴避、不觸發反應），再處理到期的狀態。 */
function tickPlayer(s: Session, state: CharacterState): CharacterState {
  const due = dueDamage(s.playerStatus, s.timeMs)
  s.playerStatus = due.state
  let current = state
  if (due.damage > 0) {
    enterCombat(s)
    current = applyHit(s, state, resolveIncoming(s, state, { kind: 'magic', damage: due.damage }))
    if (current.hp === 0) return die(s, current)
  }
  const expired = expire(s.playerStatus, s.timeMs)
  s.playerStatus = expired.state
  for (const status of expired.ended) emit(s, { type: 'status-ended', target: { kind: 'player' }, status })
  return expired.ended.includes('form') ? formExpired(s, current) : current
}

/** 每個步長開頭的狀態結算：怪物與玩家身上的持續傷害與到期；回傳玩家結算後的狀態。 */
export function tickStatuses(s: Session, state: CharacterState): CharacterState {
  let current = state
  for (const { id, status } of s.monsters) if (status.entries.length > 0) current = tickMonster(s, current, id)
  return tickPlayer(s, current)
}
