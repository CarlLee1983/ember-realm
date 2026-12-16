import { inSafeZone } from '../map'
import { dismissCompanion, replaceCompanion } from '../companions'
import type { Session } from '../session'
import type { CommandOf, CommandResult } from './types'

/**
 * 下同伴指令：對單一同伴（編號）或全部（'all'）切換模式或解散。沒有這個編號的同伴（對全部下令時一隻也沒有）回 companion-not-found；
 * 攻擊指令的目標不存在或站在安全區內回 target-not-attackable，一隻也不會改。待生成的同伴也收得到指令。
 */
export function runCompanionCommand(s: Session, command: CommandOf<'companion-command'>): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  const chosen = command.companionId === 'all' ? s.companions : s.companions.filter(companion => companion.id === command.companionId)
  if (chosen.length === 0) return { ok: false, reason: 'companion-not-found' }
  const { order } = command
  if (order.kind === 'attack') {
    const monster = s.monsters.find(other => other.id === order.monsterId)
    if (!monster || inSafeZone(s.map, monster.position)) return { ok: false, reason: 'target-not-attackable' }
  }
  for (const companion of chosen) {
    if (order.kind === 'dismiss') dismissCompanion(s, companion, 'command')
    else replaceCompanion(s, { ...companion, mode: order.kind, target: order.kind === 'attack' ? order.monsterId : null })
  }
  return { ok: true }
}
