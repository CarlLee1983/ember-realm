import type { BuffEffect } from '../data/skills'
import type { HarmfulStatus, OnHitStatus } from '../data/status'
import type { Actor } from './events'
import { statusImmuneOf, type MonsterState } from './monsters'
import { dissolve, hasStatus, inflict, successChance, type StatusKind } from './status'
import { emit, type Session } from './session'

const monsterActor = (monster: MonsterState): Actor => ({ kind: 'monster', id: monster.id })
const playerActor: Actor = { kind: 'player' }

/**
 * 怪物吃不吃得下這個狀態（狀態技能與命中附帶共用）：免疫的怪物不取亂數；其餘取一個亂數，
 * 成功率 = 基礎成功率（百分點）扣魔法抗性的階梯減免與該狀態的抗性，夾在上下限之間（見 successChance）。
 */
export function statusLands(s: Session, monster: MonsterState, kind: HarmfulStatus, basePercent: number): boolean {
  const { kindData } = monster
  return !statusImmuneOf(kindData).includes(kind) && s.random() < successChance(basePercent, kindData.magicResist, kindData.statusResist?.[kind] ?? 0)
}

/** 重擊、彈藥與被動的命中附帶狀態：機率（0 到 1）當基礎成功率走 statusLands，成功就掛上。 */
export function applyOnHit(s: Session, monster: MonsterState, onHit: OnHitStatus): MonsterState {
  return statusLands(s, monster, onHit.status, onHit.chance * 100) ? inflictOnMonster(s, monster, onHit.status, onHit.strength ?? 0, onHit.durationMs) : monster
}

/** 怪物身上掛上狀態並發出事件；被控制保護擋下就原樣回傳。呼叫端負責把回傳的怪物放回場上。 */
export function inflictOnMonster(s: Session, monster: MonsterState, kind: HarmfulStatus, strength: number, durationMs: number, maxStacks?: number, stackGain?: number): MonsterState {
  const status = inflict(monster.status, kind, strength, durationMs, s.timeMs, maxStacks, stackGain)
  if (!status) return monster
  emit(s, { type: 'status-applied', target: monsterActor(monster), status: kind, durationMs })
  return { ...monster, status }
}

/** 玩家身上掛上狀態（含護盾）並發出事件；被控制保護擋下回傳 false。 */
export function inflictOnPlayer(s: Session, kind: StatusKind, strength: number, durationMs: number, maxStacks?: number, stackGain?: number): boolean {
  const status = inflict(s.playerStatus, kind, strength, durationMs, s.timeMs, maxStacks, stackGain)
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
  const retained = s.buffs.filter(buff => buff.skillId !== skillId && (effect.group === undefined || buff.effect.group !== effect.group))
  s.buffs = [...retained, { skillId, name, effect, endsAt: s.timeMs + effect.durationMs }]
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
