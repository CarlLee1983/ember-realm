import { regenRules } from '../data/combat'
import { regenerate, type CharacterState } from './character'
import { expireBuffs } from './abilities'
import { monsterAct, playerAttack, respawnDue } from './fight'
import { expireGround, pickUp } from './ground-items'
import { inSafeZone, tileOf } from './map'
import { canStrike, chase, walk } from './movement'
import { emit, playerStats, reportLoad, type Session } from './session'
import { distancePerStep, STEP_MS, WALK_SPEED } from './timing'
import { takePortal } from './travel'

/** 玩家這一步要做的事：撿取、互動、追擊出手，或沿路徑走。 */
function playerAct(s: Session, state: CharacterState): CharacterState {
  const monster = s.monsters.find(other => other.id === s.target)
  const distance = () => distancePerStep((WALK_SPEED * playerStats(s, state).moveSpeed) / 100)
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
  if (canStrike(s.map, s.player, monster.position)) return s.timeMs >= s.nextAttackAt ? playerAttack(s, state, monster) : state
  s.player = chase(s.pathfinder, s.player, tileOf(monster.position), distance())
  return state
}

function regen(s: Session, state: CharacterState): CharacterState {
  if (s.timeMs < s.nextRegenAt || s.load !== 'normal') return state
  s.nextRegenAt = s.timeMs + regenRules.intervalMs
  return regenerate(state, playerStats(s, state), inSafeZone(s.map, s.player.position) ? regenRules.safeZoneMultiplier : 1)
}

/** 推進一個固定步長：玩家先動，再重生、怪物依序行動、自然回復、過場景切換點。 */
export function step(s: Session) {
  s.timeMs += STEP_MS
  expireBuffs(s)
  expireGround(s)
  if (!s.character) return
  let state = playerAct(s, s.character)
  respawnDue(s)
  const here = s.mapId
  for (const { id } of s.monsters) {
    if (s.mapId !== here) break
    const monster = s.monsters.find(other => other.id === id)
    if (monster) state = monsterAct(s, state, monster)
  }
  s.character = regen(s, state)
  takePortal(s)
  reportLoad(s)
}
