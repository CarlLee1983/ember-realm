import type { QuestDef } from '../data/quests'
import type { CommandResult } from './commands/types'
import { addItem, countInPack, type InventoryState } from './inventory'
import { itemInfo, itemRef } from './items'
import { withinReach } from './movement'
import { findNpcs } from './npcs'
import { emit, type Session } from './session'

/**
 * 等級任務的規則（見 GLOSSARY「等級任務」）：同時只有一個進行中的任務、每個任務只能完成一次。
 * 收集型的進度由背包裡的任務道具數量推導（單一真相），擊殺型存計數；目標達成後不再累計。
 */

/** 一個任務在存檔與 Session 裡的狀態：進行中帶擊殺計數（收集型恆為 0，進度看背包），或已完成；沒有紀錄就是還沒接過（或已放棄）。 */
export type QuestState = { readonly state: 'active'; readonly kills: number } | { readonly state: 'done' }

/** 任務 id 對狀態。 */
export type QuestLog = Readonly<Record<string, QuestState>>

/** quest-not-found：任務表沒有這個 id；class-mismatch：不是你的職業的任務；quest-done：已經完成過；quest-active：已有進行中的等級任務；quest-not-active：這個任務不在進行中；objective-unmet：目標還沒達成；load-full：負重滿載，領不了獎勵。 */
export type QuestRejection = 'quest-not-found' | 'class-mismatch' | 'quest-done' | 'quest-active' | 'quest-not-active' | 'objective-unmet' | 'load-full'

export interface QuestCommand {
  readonly type: 'accept-quest' | 'report-quest' | 'abandon-quest'
  readonly questId: string
}

/** 進行中的等級任務（同時最多一個）。 */
export function activeQuest(s: Session): QuestDef | undefined {
  return s.quests.find(quest => s.questLog[quest.id]?.state === 'active')
}

/** 目前的進度（最多到需要的量）：收集型數背包裡的任務道具，擊殺型讀計數。 */
export function progressOf(s: Session, quest: QuestDef): number {
  const { objective } = quest
  if (objective.kind === 'collect') return Math.min(countInPack(s.inventory.pack, objective.itemId), objective.quantity)
  const state = s.questLog[quest.id]
  return state?.state === 'active' ? Math.min(state.kills, objective.quantity) : 0
}

/** 掉寶時要抽的任務道具：進行中的收集任務還沒收集夠，目標道具才算「在條件內」。 */
export function openQuestItems(s: Session): ReadonlySet<string> {
  const quest = activeQuest(s)
  return quest?.objective.kind === 'collect' && progressOf(s, quest) < quest.objective.quantity ? new Set([quest.objective.itemId]) : new Set()
}

function giverInReach(s: Session, quest: QuestDef): boolean {
  return findNpcs(s.world, quest.npc).some(({ mapId, npc }) => mapId === s.mapId && npc.role === 'quest-giver' && withinReach(s.map, s.player.position, npc.at))
}

/** 進度改變：發 quest-progress 與存檔事件（目前數量、需要數量、是否達成）。 */
function announceProgress(s: Session, quest: QuestDef) {
  const current = progressOf(s, quest)
  emit(s, { type: 'quest-progress', questId: quest.id, name: quest.name, current, required: quest.objective.quantity, done: current >= quest.objective.quantity })
  emit(s, { type: 'save-due' })
}

/** 擊殺：進行中的擊殺任務指定的種類，計數加一（達成後不再累計）。 */
export function recordKill(s: Session, monsterKind: string) {
  const quest = activeQuest(s)
  const state = quest && s.questLog[quest.id]
  if (!quest || state?.state !== 'active' || quest.objective.kind !== 'kill' || quest.objective.monster !== monsterKind || state.kills >= quest.objective.quantity) return
  s.questLog = { ...s.questLog, [quest.id]: { state: 'active', kills: state.kills + 1 } }
  announceProgress(s, quest)
}

/** 撿東西之前的收集進度；沒有進行中的收集任務為 null。 */
export function collectProgress(s: Session): number | null {
  const quest = activeQuest(s)
  return quest?.objective.kind === 'collect' ? progressOf(s, quest) : null
}

/** 撿起東西之後：收集進度比 before 多了就報告（多撿的、達成之後的不算）。 */
export function announceCollected(s: Session, before: number | null) {
  const quest = activeQuest(s)
  if (before !== null && quest && progressOf(s, quest) > before) announceProgress(s, quest)
}

/** 背包裡不留這種任務道具（回報與放棄都清乾淨，多撿的也一起）。 */
function withoutItem(inventory: InventoryState, itemId: string): InventoryState {
  return { ...inventory, pack: inventory.pack.filter(entry => entry.itemId !== itemId) }
}

function accept(s: Session, quest: QuestDef, classId: string, level: number): CommandResult {
  if (!giverInReach(s, quest)) return { ok: false, reason: 'out-of-reach' }
  if (quest.classId !== classId) return { ok: false, reason: 'class-mismatch' }
  if (level < quest.level) return { ok: false, reason: 'level-too-low' }
  if (s.questLog[quest.id]?.state === 'done') return { ok: false, reason: 'quest-done' }
  if (activeQuest(s)) return { ok: false, reason: 'quest-active' }
  s.questLog = { ...s.questLog, [quest.id]: { state: 'active', kills: 0 } }
  emit(s, { type: 'quest-accepted', questId: quest.id, name: quest.name })
  emit(s, { type: 'save-due' })
  return { ok: true }
}

/** 回報：消耗任務道具、發獎勵（裝備是強化階 0 的實例）並標記完成；滿載不能領取，任務保留。 */
function report(s: Session, quest: QuestDef): CommandResult {
  if (!giverInReach(s, quest)) return { ok: false, reason: 'out-of-reach' }
  if (s.questLog[quest.id]?.state !== 'active') return { ok: false, reason: 'quest-not-active' }
  if (progressOf(s, quest) < quest.objective.quantity) return { ok: false, reason: 'objective-unmet' }
  if (s.load === 'full') return { ok: false, reason: 'load-full' }
  const spent = quest.objective.kind === 'collect' ? withoutItem(s.inventory, quest.objective.itemId) : s.inventory
  s.inventory = quest.rewards.reduce((held, { itemId, quantity = 1 }) => addItem(held, s.items, itemId, quantity), spent)
  s.questLog = { ...s.questLog, [quest.id]: { state: 'done' } }
  const rewards = quest.rewards.flatMap(({ itemId, quantity = 1 }) => {
    const info = itemInfo(s.items, itemId)
    return info ? [{ ...itemRef(info), quantity }] : []
  })
  emit(s, { type: 'quest-completed', questId: quest.id, name: quest.name, rewards })
  emit(s, { type: 'save-due' })
  return { ok: true }
}

/** 放棄：不必靠近 NPC，清掉進度與任務道具，之後可以重新接取。 */
function abandon(s: Session, quest: QuestDef): CommandResult {
  if (s.questLog[quest.id]?.state !== 'active') return { ok: false, reason: 'quest-not-active' }
  if (quest.objective.kind === 'collect') s.inventory = withoutItem(s.inventory, quest.objective.itemId)
  s.questLog = Object.fromEntries(Object.entries(s.questLog).filter(([id]) => id !== quest.id))
  emit(s, { type: 'quest-abandoned', questId: quest.id, name: quest.name })
  emit(s, { type: 'save-due' })
  return { ok: true }
}

/**
 * 接取、回報、放棄任務。接取的判定順序：任務存在、站在任務 NPC 旁、職業相符、等級達到節點、還沒完成、沒有別的進行中任務；
 * 回報：任務存在、站在 NPC 旁、在進行中、目標達成、負重不是滿載；放棄：任務存在、在進行中。被拒不改狀態、不發事件。
 */
export function runQuestCommand(s: Session, command: QuestCommand): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  const quest = s.quests.find(candidate => candidate.id === command.questId)
  if (!quest) return { ok: false, reason: 'quest-not-found' }
  switch (command.type) {
    case 'accept-quest':
      return accept(s, quest, s.character.classId, s.character.level)
    case 'report-quest':
      return report(s, quest)
    case 'abandon-quest':
      return abandon(s, quest)
  }
}
