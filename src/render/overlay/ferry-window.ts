import type { Game } from '../../core/game'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import { windowHeader } from './live-window'
import { createServiceWindow, type ServiceWindow } from './service-window'

/** 船夫的視窗：寫明目的地與票價，確認後才搭船；金幣不足時停用按鈕並寫出差額。 */
export function createFerryWindow(root: HTMLElement, game: Game): ServiceWindow {
  return createServiceWindow(root, game, {
    key: ({ inventory }, { passage }, message) => JSON.stringify([passage, inventory.gold, message]),
    build: ({ inventory }, npc, message, run, close) => {
      const { passage } = npc
      if (!passage) throw new Error(`NPC ${npc.id} 沒有航線`)
      const { name, fare } = passage
      const short = fare > inventory.gold
      const action = button('搭船', `搭船到${name}`, () => confirmDialog(root, {
        label: '確認搭船',
        text: `付 ${fare} 金幣買船票，搭船到${name}？`,
        onConfirm: () => run({ type: 'take-boat' }),
      }))
      action.disabled = short
      return el(
        'section',
        { class: 'window service-window ferry-window', role: 'dialog', 'aria-label': '航線' },
        windowHeader(npc.name, close),
        el('dl', { class: 'info' }, el('dt', {}, '金幣'), el('dd', { 'data-testid': 'ferry-gold' }, String(inventory.gold))),
        el('p', { class: 'message', role: 'status' }, message),
        el('ul', { class: 'items' }, el(
          'li',
          { 'data-testid': 'ferry-passage' },
          el('span', { class: 'item-name' }, name),
          el('span', { class: short ? 'price warn' : 'price', 'data-testid': 'ferry-fare' }, `${fare} 金幣`),
          ...(short ? [el('span', { class: 'warn', 'data-testid': 'ferry-short' }, `還差 ${fare - inventory.gold} 金幣`)] : []),
          action,
        )),
      )
    },
  })
}
