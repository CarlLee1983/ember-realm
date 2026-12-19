import { sameSpace } from '../overland'
import { blocksActing } from '../encumbrance'
import { basicAttackPlan, lacksAmmo } from '../firing'
import { planRoute } from '../movement'
import { clearPendingSkill, type Session } from '../session'
import type { CommandOf, CommandResult } from './types'

type TargetingCommand = CommandOf<'move' | 'attack' | 'pick-up' | 'interact'>

/** 移動、追擊、撿取、互動：換一個行動目標，並清掉其他目標。 */
export function runTargetingCommand(s: Session, command: TargetingCommand): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  // 原本的即時指令會撤回待放技能。允許硬直中排招時，等新指令成立才撤回。
  if (!s.hitReactions) clearPendingSkill(s)
  switch (command.type) {
    case 'move':
      s.target = null
      s.pickupTarget = null
      s.interactTarget = null
      s.player = { ...s.player, route: planRoute(s.pathfinder, s.player.position, command.to), chaseGoal: null }
      break
    case 'attack':
      if (!s.monsters.some(monster => monster.id === command.monsterId)) return { ok: false, reason: 'monster-not-found' }
      if (blocksActing(s.load)) return { ok: false, reason: 'overloaded' }
      if (lacksAmmo(s, basicAttackPlan(s))) return { ok: false, reason: 'no-ammo' }
      s.target = command.monsterId
      s.pickupTarget = null
      s.interactTarget = null
      s.player = { ...s.player, route: [], chaseGoal: null }
      break
    case 'pick-up':
      if (!s.ground.some(item => item.id === command.groundItemId && sameSpace(s.world, item.mapId, s.mapId))) return { ok: false, reason: 'ground-item-not-found' }
      s.target = null
      s.pickupTarget = command.groundItemId
      s.interactTarget = null
      s.player = { ...s.player, route: [], chaseGoal: null }
      break
    case 'interact':
      if (!s.map.npcs.some(npc => npc.id === command.npcId)) return { ok: false, reason: 'npc-not-found' }
      s.target = null
      s.pickupTarget = null
      s.interactTarget = command.npcId
      s.player = { ...s.player, route: [], chaseGoal: null }
      break
  }
  s.pendingSkill = null
  return { ok: true }
}
