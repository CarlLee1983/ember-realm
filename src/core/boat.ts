import { boatRules } from '../data/boat'
import { npcInReach } from './npcs'
import { toWorld } from './overland'
import { emit, type Session } from './session'
import { travelTo } from './travel'
import type { CommandResult } from './commands/types'

export interface BoatCommand {
  readonly type: 'take-boat'
}

/**
 * 搭船：付船票，落在身旁船夫指定的對岸落腳點，之後發 boarded-boat 與 save-due。判定順序：有角色、站在船夫旁、金幣足夠；
 * 被拒不扣金幣、不改狀態。不檢查到訪與等級。
 */
export function takeBoat(s: Session): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  const ferryman = npcInReach(s.map, s.player.position, 'ferryman')
  if (!ferryman) return { ok: false, reason: 'out-of-reach' }
  const { fare } = boatRules
  if (fare > s.inventory.gold) return { ok: false, reason: 'insufficient-gold' }
  const fromMapId = s.mapId
  s.inventory = { ...s.inventory, gold: s.inventory.gold - fare }
  travelTo(s, ferryman.to, toWorld(s.world, ferryman.to, ferryman.arrival))
  emit(s, { type: 'boarded-boat', at: { ...s.player.position }, fromMapId, mapId: s.mapId, name: s.map.name, gold: fare })
  emit(s, { type: 'save-due' })
  return { ok: true }
}
