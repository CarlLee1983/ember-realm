import type { BuffEffect } from '../data/skills'
import type { HarmfulStatus } from '../data/status'
import type { Actor } from './events'
import type { MonsterState } from './monsters'
import { dissolve, hasStatus, inflict, type StatusKind } from './status'
import { emit, type Session } from './session'

const monsterActor = (monster: MonsterState): Actor => ({ kind: 'monster', id: monster.id })
const playerActor: Actor = { kind: 'player' }

/** 怪物身上掛上狀態並發出事件；被控制保護擋下就原樣回傳。呼叫端負責把回傳的怪物放回場上。 */
export function inflictOnMonster(s: Session, monster: MonsterState, kind: HarmfulStatus, strength: number, durationMs: number): MonsterState {
  const status = inflict(monster.status, kind, strength, durationMs, s.timeMs)
  if (!status) return monster
  emit(s, { type: 'status-applied', target: monsterActor(monster), status: kind, durationMs })
  return { ...monster, status }
}

/** 玩家身上掛上狀態（含護盾）並發出事件；被控制保護擋下回傳 false。 */
export function inflictOnPlayer(s: Session, kind: StatusKind, strength: number, durationMs: number): boolean {
  const status = inflict(s.playerStatus, kind, strength, durationMs, s.timeMs)
  if (!status) return false
  s.playerStatus = status
  emit(s, { type: 'status-applied', target: playerActor, status: kind, durationMs })
  return true
}

/** 受到傷害就解除睡眠（暈眩、束縛、冰凍被打不解除）；回傳更新後的怪物。 */
export function wakeMonster(s: Session, monster: MonsterState): MonsterState {
  if (!hasStatus(monster.status, 'sleep')) return monster
  emit(s, { type: 'status-ended', target: monsterActor(monster), status: 'sleep' })
  return { ...monster, status: dissolve(monster.status, 'sleep', s.timeMs) }
}

export function wakePlayer(s: Session) {
  if (!hasStatus(s.playerStatus, 'sleep')) return
  s.playerStatus = dissolve(s.playerStatus, 'sleep', s.timeMs)
  emit(s, { type: 'status-ended', target: playerActor, status: 'sleep' })
}

/** 開始一個增益（同一個技能重施只留新的，時間刷新）並發出事件。 */
export function startBuff(s: Session, skillId: string, name: string, effect: BuffEffect) {
  s.buffs = [...s.buffs.filter(buff => buff.skillId !== skillId), { skillId, name, effect, endsAt: s.timeMs + effect.durationMs }]
  emit(s, { type: 'buff-started', skillId, name, durationMs: effect.durationMs })
}

/**
 * 隱身被解除（出手攻擊或受到傷害；時間到期不走這裡）：發出狀態結束事件，並觸發施放它的技能所帶的 onBreak 增益。
 * 沒有隱身就什麼都不做。
 */
export function breakStealth(s: Session) {
  if (!hasStatus(s.playerStatus, 'stealth')) return
  s.playerStatus = dissolve(s.playerStatus, 'stealth', s.timeMs)
  emit(s, { type: 'status-ended', target: playerActor, status: 'stealth' })
  const sourceId = s.stealthSource
  const source = sourceId === null ? undefined : s.skills[sourceId]
  s.stealthSource = null
  if (sourceId !== null && source?.effect.kind === 'stealth' && source.effect.onBreak) startBuff(s, sourceId, source.name, source.effect.onBreak)
}
