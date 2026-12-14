import type { Game } from '../../core/game'
import { el } from './dom'
import { windowHeader } from './live-window'
import { createServiceWindow, type ServiceWindow } from './service-window'

/** NPC 對話框：顯示守衛的一句指引（文字在地圖資料裡）。 */
export function createDialogueWindow(root: HTMLElement, game: Game): ServiceWindow {
  return createServiceWindow(root, game, {
    key: (_snapshot, npc) => JSON.stringify([npc.name, npc.line]),
    build: (_snapshot, npc, _message, _run, close) =>
      el('section', { class: 'window dialogue-window', role: 'dialog', 'aria-label': '對話' }, windowHeader(npc.name, close), el('p', { class: 'line', 'data-testid': 'dialogue-line' }, npc.line ?? '')),
  })
}
