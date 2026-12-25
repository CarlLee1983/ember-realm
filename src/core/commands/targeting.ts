import { planGuide } from '../guide'
import { tileOf, type Tile } from '../map'
import { regionAt, sameSpace, toLocal } from '../overland'
import { blocksActing } from '../encumbrance'
import { basicAttackPlan, lacksAmmo } from '../firing'
import { planRoute } from '../movement'
import type { CharacterState } from '../character'
import { classOf, clearPendingSkill, type Session } from '../session'
import type { CommandOf, CommandResult } from './types'

type TargetingCommand = CommandOf<'move' | 'attack' | 'pick-up' | 'interact'>

/** 引路到模擬座標 to 這一站的路徑；和 planRoute 一樣先回到所在格的格心。走不到是 null。 */
function guidedRoute(s: Session, { level }: CharacterState, to: Tile): Tile[] | null {
  const mapId = regionAt(s.world, s.mapId, to)
  const guide = planGuide(s.world, { mapId: s.mapId, at: s.player.position, level, foundStairs: s.foundStairs }, { mapId, at: toLocal(s.world, mapId, to) })
  if (!guide) return null
  const from = tileOf(s.player.position)
  const centred = s.player.position.x === from.x && s.player.position.y === from.y
  return [...(centred ? [] : [from]), ...guide.tiles]
}

/** 移動、追擊、撿取、互動：換一個行動目標，並清掉其他目標。 */
export function runTargetingCommand(s: Session, command: TargetingCommand): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  // 原本的即時指令會撤回待放技能。允許硬直中排招時，等新指令成立才撤回。
  if (!s.hitReactions) clearPendingSkill(s)
  // 定時步行時，連點間隔可能短於半格。沿用同一目標的路徑，換目標或取消施法追擊仍重算。
  const keepRoute = classOf(s, s.character).walkStepMs !== undefined && !s.pendingSkill
  switch (command.type) {
    case 'move': {
      const guided = command.guided ? guidedRoute(s, s.character, command.to) : undefined
      if (guided === null) return { ok: false, reason: 'no-route' }
      s.target = null
      s.pickupTarget = null
      s.interactTarget = null
      // 點到牆或隔水格時，實際終點是最近可達格。終點相同就不折返格心。
      const route = guided ?? planRoute(s.pathfinder, s.player.position, command.to)
      const end = s.player.route.at(-1), next = route.at(-1)
      // 終點相同的舊路徑可能穿過引路要避開的區，引路一律換新路。
      if (!guided && keepRoute && !s.player.chaseGoal && end && next?.x === end.x && next.y === end.y) break
      s.player = { ...s.player, route, chaseGoal: null }
      break
    }
    case 'attack':
      if (!s.monsters.some(monster => monster.id === command.monsterId)) return { ok: false, reason: 'monster-not-found' }
      if (blocksActing(s.load)) return { ok: false, reason: 'overloaded' }
      if (lacksAmmo(s, basicAttackPlan(s))) return { ok: false, reason: 'no-ammo' }
      if (keepRoute && s.target === command.monsterId) break
      s.target = command.monsterId
      s.pickupTarget = null
      s.interactTarget = null
      s.player = { ...s.player, route: [], chaseGoal: null }
      break
    case 'pick-up':
      if (!s.ground.some(item => item.id === command.groundItemId && sameSpace(s.world, item.mapId, s.mapId))) return { ok: false, reason: 'ground-item-not-found' }
      if (keepRoute && s.pickupTarget === command.groundItemId) break
      s.target = null
      s.pickupTarget = command.groundItemId
      s.interactTarget = null
      s.player = { ...s.player, route: [], chaseGoal: null }
      break
    case 'interact': {
      const npc = s.map.npcs.find(other => other.id === command.npcId)
      if (!npc) return { ok: false, reason: 'npc-not-found' }
      const guided = command.guided ? guidedRoute(s, s.character, npc.at) : undefined
      if (guided === null) return { ok: false, reason: 'no-route' }
      if (!guided && keepRoute && s.interactTarget === command.npcId) break
      s.target = null
      s.pickupTarget = null
      s.interactTarget = command.npcId
      // 追擊目標格沒變就沿用現有路徑（見 chase），互動途中不會改走幾何最短路。
      s.player = { ...s.player, route: guided ?? [], chaseGoal: guided ? npc.at : null }
      break
    }
  }
  s.pendingSkill = null
  return { ok: true }
}
