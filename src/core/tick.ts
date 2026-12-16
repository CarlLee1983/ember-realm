import { regenRules } from '../data/combat'
import { regenerate, type CharacterState } from './character'
import { expireBuffs } from './abilities'
import { regenFromBuffs } from './buff-regen'
import { respawnBossesDue } from './bosses'
import { companionsAct } from './companion-ai'
import { monsterAct, respawnDue } from './fight'
import { expireGround, pickUp } from './ground-items'
import { inSafeZone } from './map'
import { canStrike, chase, walk } from './movement'
import { isLowSatiety, tickSatiety } from './satiety'
import { tickRecords } from './recovery'
import { pursue } from './pursuit'
import { emit, playerStats, reportLoad, type Session } from './session'
import { isControlled } from './status'
import { tickStatuses } from './status-tick'
import { distancePerStep, STEP_MS, WALK_SPEED } from './timing'
import { syncZone } from './places'
import { speedMultiplier } from './speed'
import { expireTimedItems } from './timed-items'
import { takePortal } from './travel'

/** 復原紀錄的剩餘時間隨遊戲時間遞減；到期的移除並通知。 */
function expireRecords(s: Session, state: CharacterState): CharacterState {
  const aged = tickRecords(state, STEP_MS)
  for (const recordId of aged.expired) emit(s, { type: 'recovery-expired', recordId })
  return aged.state
}

/** 玩家這一步要做的事：撿取、互動、追擊出手，或沿路徑走；被暈眩、束縛、冰凍或睡眠時什麼都不做。 */
function playerAct(s: Session, state: CharacterState): CharacterState {
  if (isControlled(s.playerStatus)) return state
  const monster = s.monsters.find(other => other.id === s.target)
  const distance = () => distancePerStep(WALK_SPEED * speedMultiplier(playerStats(s, state).moveSpeed - 100))
  const wanted = s.ground.find(item => item.id === s.pickupTarget)
  if (!monster && wanted) {
    if (canStrike(s.map, s.player, wanted.tile)) pickUp(s, wanted, state)
    else s.player = chase(s.pathfinder, s.player, wanted.tile, distance())
    return state
  }
  const npc = s.map.npcs.find(other => other.id === s.interactTarget)
  if (!monster && npc) {
    if (canStrike(s.map, s.player, npc.at)) {
      s.interactTarget = null
      emit(s, { type: 'npc-interacted', npcId: npc.id, role: npc.role })
    } else {
      s.player = chase(s.pathfinder, s.player, npc.at, distance())
    }
    return state
  }
  if (!monster) {
    s.player = walk(s.player, distance())
    return state
  }
  return pursue(s, state, monster, distance)
}

function regen(s: Session, state: CharacterState): CharacterState {
  if (s.timeMs < s.nextRegenAt || s.load !== 'normal' || isLowSatiety(state.satiety)) return state
  s.nextRegenAt = s.timeMs + regenRules.intervalMs
  return regenerate(state, playerStats(s, state), inSafeZone(s.map, s.player.position) ? regenRules.safeZoneMultiplier : 1)
}

/** 推進一個固定步長：先結算狀態（持續傷害、到期），玩家動，同伴依編號行動，增益的持續回復（每整秒），再重生、怪物依序行動、自然回復、過場景切換點。 */
export function step(s: Session) {
  s.timeMs += STEP_MS
  expireBuffs(s)
  expireGround(s)
  if (!s.character) return
  expireTimedItems(s)
  let state = regenFromBuffs(s, companionsAct(s, playerAct(s, tickStatuses(s, expireRecords(s, tickSatiety(s, s.character, STEP_MS))))))
  respawnDue(s)
  respawnBossesDue(s)
  const here = s.mapId
  for (const [index, { id }] of s.monsters.entries()) {
    if (s.mapId !== here) break
    const hinted = s.monsters[index]
    const monster = hinted?.id === id ? hinted : s.monsters.find(other => other.id === id)
    if (monster) state = monsterAct(s, state, monster)
  }
  s.character = regen(s, state)
  takePortal(s)
  syncZone(s)
  reportLoad(s)
}
