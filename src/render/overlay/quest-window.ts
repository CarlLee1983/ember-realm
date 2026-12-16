import type { Command, Game } from '../../core/game'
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

function entry(root: HTMLElement, quest: QuestSnapshot, run: (command: Command) => void): HTMLElement {
  const { status } = quest
  const accept = button('接取', `接取${quest.name}`, () => run({ type: 'accept-quest', questId: quest.id }))
  const report = button('回報', `回報${quest.name}`, () => run({ type: 'report-quest', questId: quest.id }))
  return el(
    'section',
    { class: 'quest-entry', 'data-testid': 'quest-entry', 'data-quest-id': quest.id, 'data-status': status },
    el('h3', {}, `${quest.name}（${quest.level} 級）`),
    el('p', { class: 'line' }, quest.text),
    el('p', {}, objectiveLine(quest)),
    el('p', {}, rewardLine(quest)),
    el('p', { class: status === 'locked' ? 'requirement' : 'note', 'data-testid': 'quest-status' }, status === 'locked' ? `${statusLabels.locked}：需要 ${quest.level} 級才能接取` : statusLabels[status]),
    el('div', { class: 'actions' }, ...(status === 'available' ? [accept] : status === 'active' ? [abandonButton(root, quest, run)] : status === 'ready' ? [report, abandonButton(root, quest, run)] : [])),
  )
}

/** 任務 NPC 的對話視窗：他發放的每個職業任務依狀態出現接取、回報或放棄鈕，並列出目標、進度與獎勵；規則由核心判定，被拒的原因顯示在視窗裡。 */
export function createQuestWindow(root: HTMLElement, game: Game): ServiceWindow {
  const mine = (quests: readonly QuestSnapshot[], npcId: string) => quests.filter(quest => quest.npcId === npcId)
  return createServiceWindow(root, game, {
    key: ({ quests }, npc, message) => JSON.stringify([mine(quests, npc.id), message]),
    build: ({ quests }, npc, message, run, close) => {
      const own = mine(quests, npc.id)
      return el(
        'section',
        { class: 'window service-window quest-window', role: 'dialog', 'aria-label': '任務' },
        windowHeader(npc.name, close),
        el('p', { class: 'message', role: 'status' }, message),
        ...(own.length > 0 ? own.map(quest => entry(root, quest, run)) : [el('p', { class: 'empty', 'data-testid': 'quest-none' }, '這裡沒有適合你的職業的任務。')]),
      )
    },
  })
}
