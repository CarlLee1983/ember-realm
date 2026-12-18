import type { TeleportSource } from './events'
import { npcInReach } from './npcs'
import { emit, type Session } from './session'
import { teleportToSettlement } from './travel'
import { settlementsOf } from './zones'
import type { CommandResult } from './commands/types'

export type TeleportRejection = 'settlement-not-found' | 'settlement-unvisited' | 'already-here'

export interface TeleportCommand {
  readonly type: 'teleport'
  /** 目的地據點 id（取自快照的據點清單）。 */
  readonly settlementId: string
  readonly source: TeleportSource
}

/**
 * 傳送：玩家落在目的據點的出生點，之後發 teleported 與 save-due。判定順序：來源（傳送師要站在旁邊、道具要背包裡有未到期的限時傳送道具）、
 * 據點存在、據點到訪過、不是目前所在的據點地圖、金幣足夠（只有傳送師收費，費用依目的地查表）；被拒不扣金幣、不改狀態。
 * 傳送不算戰鬥：不動自然回復的計時。
 */
export function teleport(s: Session, command: TeleportCommand): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  if (command.source === 'teleporter' && !npcInReach(s.map, s.player.position, 'teleporter')) return { ok: false, reason: 'out-of-reach' }
  if (command.source === 'charm' && !s.inventory.pack.some(entry => s.items[entry.itemId]?.use?.kind === 'open-teleport')) return { ok: false, reason: 'item-not-found' }
  const destination = settlementsOf(s.world).find(settlement => settlement.id === command.settlementId)
  if (!destination) return { ok: false, reason: 'settlement-not-found' }
  if (!s.visited.includes(destination.id)) return { ok: false, reason: 'settlement-unvisited' }
  if (s.map.settlement?.id === destination.id) return { ok: false, reason: 'already-here' }
  const gold = command.source === 'teleporter' ? destination.teleportFee : 0
  if (gold > s.inventory.gold) return { ok: false, reason: 'insufficient-gold' }
  const fromMapId = s.mapId
  s.inventory = { ...s.inventory, gold: s.inventory.gold - gold }
  teleportToSettlement(s, destination)
  emit(s, { type: 'teleported', at: { ...s.player.position }, fromMapId, settlementId: destination.id, name: destination.name, gold, source: command.source })
  emit(s, { type: 'save-due' })
  return { ok: true }
}
