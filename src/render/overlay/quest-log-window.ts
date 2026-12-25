import type { Game } from '../../core/game'
import { rejectMessages } from './labels'
import { createLiveWindow, windowHeader } from './live-window'
import { abandonButton, objectiveLine } from './quest-parts'
import { el } from './dom'

export interface QuestLogWindow {
  toggle(): void
}

/** 任務紀錄視窗（J）：進行中的任務與目標進度（放棄要確認）、下方列已完成的任務名稱；全由快照的任務清單推導。 */
export function createQuestLogWindow(root: HTMLElement, game: Game): QuestLogWindow {
  let message = ''
  const run = (command: Parameters<Game['dispatch']>[0]) => {
    const result = game.dispatch(command)
    message = result.ok ? '' : rejectMessages[result.reason]
  }
  const live = createLiveWindow(
    root,
    {
      key: () => {
        const { character, quests } = game.snapshot()
        return character ? JSON.stringify([quests.map(({ id, status, progress }) => [id, status, progress]), message]) : null
      },
      build: close => {
        const { quests } = game.snapshot()
        const active = quests.filter(quest => quest.status === 'active' || quest.status === 'ready')
        const done = quests.filter(quest => quest.status === 'done')
        return el(
          'section',
          { class: 'window desk-window quest-log-window', role: 'dialog', 'aria-label': '任務紀錄' },
          windowHeader('任務紀錄', close),
          el('div', { class: 'desk-pane' },
            el('h3', {}, '進行中'),
            el(
              'ul',
              { class: 'items', 'data-testid': 'quest-active-list' },
              ...(active.length > 0
                ? active.map(quest =>
                    el(
                      'li',
                      { 'data-testid': 'quest-active', 'data-quest-id': quest.id, 'data-status': quest.status },
                      el('span', { class: 'item-name' }, quest.name),
                      objectiveLine(quest),
                      el('span', { class: 'note' }, quest.status === 'ready' ? '目標達成，回任務 NPC 回報' : ''),
                      abandonButton(root, quest, run),
                    ),
                  )
                : [el('li', { class: 'empty' }, '目前沒有進行中的任務。')]),
            ),
            el('h3', {}, '已完成'),
            el('ul', { class: 'items', 'data-testid': 'quest-done-list' }, ...(done.length > 0 ? done.map(quest => el('li', { 'data-testid': 'quest-done' }, quest.name)) : [el('li', { class: 'empty' }, '還沒有完成的任務。')])),
          ),
          el('p', { class: 'message', role: 'status' }, message),
        )
      },
    },
    'left',
  )
  return {
    toggle() {
      if (live.isOpen()) return live.close()
      message = ''
      live.open()
    },
  }
}
