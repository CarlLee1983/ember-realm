import { gainExperience } from './fight'
import { adjustReputation, atoneOffer, reputationTier } from './reputation'
import { emit, type Session } from './session'
import { npcInReach } from './npcs'
import type { CommandResult } from './commands/types'

export type PriestRejection = 'record-not-found' | 'reputation-maxed'

/**
 * 祭司的經驗復原：站在祭司旁邊、紀錄存在（沒過期）、金幣足夠才成立。扣金幣、把損失量加回累計經驗（不經倍率、
 * 不套用豁免與分級）、刪掉那筆紀錄，可能升級（照常補滿 HP/MP；給點遵守 ADR 0003：到過的等級以內不給點）。
 * 被拒不扣金幣、不改狀態；成立後發 experience-restored 與 save-due。
 */
export function restoreExperience(s: Session, recordId: number): CommandResult {
  const state = s.character
  if (!state) return { ok: false, reason: 'no-character' }
  if (!npcInReach(s.map, s.player.position, 'priest')) return { ok: false, reason: 'out-of-reach' }
  const record = state.recoveryRecords.find(entry => entry.id === recordId)
  if (!record) return { ok: false, reason: 'record-not-found' }
  if (record.price > s.inventory.gold) return { ok: false, reason: 'insufficient-gold' }
  s.inventory = { ...s.inventory, gold: s.inventory.gold - record.price }
  const emptied = { ...state, recoveryRecords: state.recoveryRecords.filter(entry => entry.id !== recordId) }
  s.character = gainExperience(s, emptied, record.expLost, false)
  emit(s, { type: 'experience-restored', recordId, exp: record.expLost, gold: record.price, levelBefore: state.level, levelAfter: s.character.level })
  emit(s, { type: 'save-due' })
  return { ok: true }
}

/**
 * 祭司的贖罪：站在祭司旁邊、聲望還沒到平凡上緣（reputationRules.respectedAbove）、金幣足夠才成立；
 * 每次補一個步長，加完超過上緣就只補到上緣（受敬重只能靠狩獵掙得）。價格不受聲望調整。
 * 被拒不扣金幣、不改聲望；成立後發 reputation-changed 與 save-due。
 */
export function atone(s: Session): CommandResult {
  const state = s.character
  if (!state) return { ok: false, reason: 'no-character' }
  if (!npcInReach(s.map, s.player.position, 'priest')) return { ok: false, reason: 'out-of-reach' }
  const rules = s.reputationRules
  const offer = atoneOffer(rules, state)
  if (!offer.available) return { ok: false, reason: 'reputation-maxed' }
  if (offer.price > s.inventory.gold) return { ok: false, reason: 'insufficient-gold' }
  s.inventory = { ...s.inventory, gold: s.inventory.gold - offer.price }
  const { state: next, change } = adjustReputation(state, rules, Math.min(offer.step, rules.respectedAbove - state.reputation))
  s.character = next
  if (change) emit(s, { type: 'reputation-changed', ...change })
  emit(s, { type: 'atoned', gold: offer.price, delta: change?.delta ?? 0, value: next.reputation, tier: reputationTier(s.reputationRules, next.reputation) })
  emit(s, { type: 'save-due' })
  return { ok: true }
}
