import type { Game } from '../../core/game'
import type { PackEntrySnapshot } from '../../core/inventory'
import { enhancedName } from '../../core/items'
import type { StorageEntrySnapshot } from '../../core/storage'
import { loadSummary } from '../item-labels'
import { button, el } from './dom'
import { itemName, packKey } from './item-parts'
import { windowHeader } from './live-window'
import { createServiceWindow, type ServiceWindow } from './service-window'

type Move = (command: { type: 'deposit' | 'withdraw'; itemId: string; quantity?: number; enhancement?: number }) => void

function row(entry: PackEntrySnapshot | StorageEntrySnapshot, verb: '存入' | '取出', type: 'deposit' | 'withdraw', move: Move, disabled = false): HTMLElement {
  const { item, quantity } = entry
  const buttons = [
    button(verb, `${verb}${enhancedName(item)}`, () => move({ type, itemId: item.id, enhancement: item.enhancement })),
    ...(quantity > 1 ? [button(`全部${verb}`, `全部${verb}${enhancedName(item)}`, () => move({ type, itemId: item.id, quantity, enhancement: item.enhancement }))] : []),
  ]
  for (const each of buttons) each.disabled = disabled
  return el('li', { 'data-testid': `${type}-item` }, itemName(item, quantity), ...buttons)
}

const list = (rows: HTMLElement[]) => el('ul', { class: 'items' }, ...(rows.length > 0 ? rows : [el('li', { class: 'empty' }, '（空）')]))

/** 倉庫視窗：背包與倉庫兩份清單，點按鈕搬過去；倉庫的東西不計負重。 */
export function createStorageWindow(root: HTMLElement, game: Game): ServiceWindow {
  return createServiceWindow(root, game, {
    key: ({ inventory, storage, storageInfo }, _npc, message) => JSON.stringify([packKey(inventory.pack), inventory.weight, inventory.gold, storage, storageInfo, message]),
    build: ({ inventory, storage, storageInfo }, npc, message, run, close) => {
      const broke = inventory.gold < storageInfo.withdrawFee
      return el(
        'section',
        { class: 'window service-window', role: 'dialog', 'aria-label': '倉庫' },
        windowHeader(npc.name, close),
        el('dl', { class: 'info' }, el('dt', {}, '負重'), el('dd', { 'data-testid': 'storage-weight' }, loadSummary(inventory.weight, inventory.capacity)),
          el('dt', {}, '倉庫格數'),
          el('dd', { 'data-testid': 'storage-slots' }, `${storageInfo.used} / ${storageInfo.limit}`),
          el('dt', {}, '領取手續費'),
          el('dd', { 'data-testid': 'storage-fee' }, `${storageInfo.withdrawFee} 金幣（每次領取，存入免費）`),
        ),
        ...(broke ? [el('p', { class: 'message', 'data-testid': 'storage-broke' }, `金幣不足 ${storageInfo.withdrawFee}，無法領取`)] : []),
        el('p', { class: 'message', role: 'status' }, message),
        el('h3', {}, '背包'),
        list(inventory.pack.map(entry => row(entry, '存入', 'deposit', run))),
        el('h3', {}, '倉庫'),
        list(storage.map(entry => row(entry, '取出', 'withdraw', run, broke))),
      )
    },
  })
}
