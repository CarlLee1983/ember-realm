import type { Command, Game, Snapshot } from '../../core/game'
import type { QuestSnapshot, QuestStatus } from '../../core/quest-state'
import { button, el } from './dom'
import { windowHeader } from './live-window'
import { abandonButton, objectiveLine, rewardLine } from './quest-parts'
import { createServiceWindow, type ServiceWindow } from './service-window'

/** 每個狀態在視窗裡的說明；進行中與可回報的目標與進度另列一行。 */
const statusLabels: Readonly<Record<QuestStatus, string>> = {
  locked: '等級不足',
  available: '可以接取',
  active: '進行中',
  ready: '目標達成，可以回報',
  done: '已完成',
}

// 窄視窗先露出當前委託的操作鈕，同狀態仍按任務表排列。
const priority: Readonly<Record<QuestStatus, number>> = { active: 0, ready: 0, available: 1, locked: 2, done: 3 }

/** 別處的任務不會列在這個對話框裡，先告訴玩家該到哪裡交件。 */
function otherAssignment({ quests, settlements }: Snapshot, npcId: string): string {
  const current = quests.find(q => q.npcId !== npcId && (q.status === 'active' || q.status === 'ready'))
  if (!current) return ''
  const place = settlements.find(s => s.id === current.settlementId)
  if (!place) return `先完成「${current.name}」。按 J 查看進度。`
  if (current.status === 'ready') return `先回${place.name}交付「${current.name}」，再接新任務。`
  const remaining = current.required - current.progress
  return current.objective.kind === 'collect'
    ? `「${current.name}」還差 ${remaining} 個${current.objective.name}，收齊後回${place.name}交付。按 J 查看進度，放棄會清除任務物品。`
    : `「${current.name}」還要擊殺 ${remaining} 隻${current.objective.name}，完成後到${place.name}回報。按 J 查看進度，放棄會清除擊殺進度。`
}

function entry(root: HTMLElement, quest: QuestSnapshot, run: (command: Command) => void, elsewhere: string): HTMLElement {
  const { status } = quest
  const blocked = status === 'available' && elsewhere !== ''
  const note = status === 'locked' ? `${statusLabels.locked}：需要 ${quest.level} 級才能接取` : statusLabels[status]
  const accept = button('接取', `接取${quest.name}`, () => run({ type: 'accept-quest', questId: quest.id }))
  const report = button('回報', `回報${quest.name}`, () => run({ type: 'report-quest', questId: quest.id }))
  return el(
    'section',
    { class: 'quest-entry', 'data-testid': 'quest-entry', 'data-quest-id': quest.id, 'data-status': status },
    el('h3', {}, `${quest.name}（${quest.level} 級）`),
    el('p', { class: 'line' }, quest.text),
    el('p', {}, objectiveLine(quest)),
    el('p', {}, rewardLine(quest)),
    el('p', { class: status === 'locked' || blocked ? 'requirement' : 'note', 'data-testid': 'quest-status' }, blocked ? elsewhere : note),
    el('div', { class: 'actions' }, ...(status === 'available' && !blocked ? [accept] : status === 'active' ? [abandonButton(root, quest, run)] : status === 'ready' ? [report, abandonButton(root, quest, run)] : [])),
  )
}

/** 任務 NPC 的對話視窗：他發放的每個職業任務依狀態出現接取、回報或放棄鈕，並列出目標、進度與獎勵；規則由核心判定，被拒的原因顯示在視窗裡。 */
export function createQuestWindow(root: HTMLElement, game: Game): ServiceWindow {
  const mine = (quests: readonly QuestSnapshot[], npcId: string) => quests.filter(quest => quest.npcId === npcId)
  return createServiceWindow(root, game, {
    key: (snapshot, npc, message) => JSON.stringify([mine(snapshot.quests, npc.id), otherAssignment(snapshot, npc.id), message]),
    build: (snapshot, npc, message, run, close) => {
      const own = mine(snapshot.quests, npc.id)
      own.sort((a, b) => priority[a.status] - priority[b.status])
      const elsewhere = otherAssignment(snapshot, npc.id)
      return el(
        'section',
        { class: 'window service-window quest-window', role: 'dialog', 'aria-label': '任務' },
        windowHeader(npc.name, close),
        el('p', { class: 'message', role: 'status' }, message),
        ...(own.length > 0 ? own.map(quest => entry(root, quest, run, elsewhere)) : [el('p', { class: 'empty', 'data-testid': 'quest-none' }, '這裡沒有適合你的職業的任務。')]),
      )
    },
  })
}
