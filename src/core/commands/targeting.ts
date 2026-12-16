import { blocksActing } from '../encumbrance'
import { basicAttackPlan, lacksAmmo } from '../firing'
import { planRoute } from '../movement'
import type { Session } from '../session'
import type { CommandOf, CommandResult } from './types'

type TargetingCommand = CommandOf<'move' | 'attack' | 'pick-up' | 'interact'>

/** 移動、追擊、撿取、互動：換一個行動目標，並清掉其他目標。 */
export function runTargetingCommand(s: Session, command: TargetingCommand): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  s.pendingSkill = null
  switch (command.type) {
    case 'move':
      s.target = null
      s.pickupTarget = null
      s.interactTarget = null
      s.player = { ...s.player, route: planRoute(s.pathfinder, s.player.position, command.to), chaseGoal: null }
      return { ok: true }
    case 'attack':
      if (!s.monsters.some(monster => monster.id === command.monsterId)) return { ok: false, reason: 'monster-not-found' }
      if (blocksActing(s.load)) return { ok: false, reason: 'overloaded' }
      if (lacksAmmo(s, basicAttackPlan(s))) return { ok: false, reason: 'no-ammo' }
      s.target = command.monsterId
      s.pickupTarget = null
      s.interactTarget = null
      s.player = { ...s.player, route: [], chaseGoal: null }
      return { ok: true }
    case 'pick-up':
      if (!s.ground.some(item => item.id === command.groundItemId && item.mapId === s.mapId)) return { ok: false, reason: 'ground-item-not-found' }
      s.target = null
      s.pickupTarget = command.groundItemId
      s.interactTarget = null
      s.player = { ...s.player, route: [], chaseGoal: null }
      return { ok: true }
    case 'interact':
      if (!s.map.npcs.some(npc => npc.id === command.npcId)) return { ok: false, reason: 'npc-not-found' }
      s.target = null
      s.pickupTarget = null
      s.interactTarget = command.npcId
      s.player = { ...s.player, route: [], chaseGoal: null }
      return { ok: true }
  }
}
