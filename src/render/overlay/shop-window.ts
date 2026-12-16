import type { Game } from '../../core/game'
import type { PackEntrySnapshot } from '../../core/inventory'
import { enhancedName } from '../../core/items'
import type { NpcSnapshot } from '../../core/npcs'
import { sellPrice } from '../../core/shop'
import { kindLabels, loadSummary } from '../item-labels'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import { itemName, packKey } from './item-parts'
import { windowHeader } from './live-window'
import { createServiceWindow, type ServiceWindow } from './service-window'

/** 商店視窗：商人的價目（購買）與背包裡可賣的道具（賣出，賣價是基準價的一半）。 */
export function createShopWindow(root: HTMLElement, game: Game): ServiceWindow {
  const sellRow = (npc: NpcSnapshot, entry: PackEntrySnapshot, run: (command: { type: 'sell'; itemId: string; quantity?: number; enhancement?: number }) => void) => {
    const { item, quantity } = entry
    const factor = npc.sellFactor
    type Sell = Parameters<typeof run>[0]
    /** 強化過的裝備賣掉不會多拿錢（賣價只看基準價），先彈確認。 */
    const sell = (command: Sell) =>
      item.enhancement === 0
        ? run(command)
        : confirmDialog(root, { label: '確認賣出', text: `${enhancedName(item)} 已經強化過，商人只看基準價，賣價 ${sellPrice(item, factor)} 金幣，強化不會折算。確定要賣出嗎？`, onConfirm: () => run(command) })
    return el(
      'li',
      { 'data-testid': 'sell-item' },
      itemName(item, quantity),
      el('span', { class: 'weight' }, `賣價 ${sellPrice(item, factor)}`),
      button('賣出', `賣出${enhancedName(item)}`, () => sell({ type: 'sell', itemId: item.id, enhancement: item.enhancement })),
      ...(quantity > 1 ? [button('全部賣出', `全部賣出${enhancedName(item)}`, () => run({ type: 'sell', itemId: item.id, quantity, enhancement: item.enhancement }))] : []),
    )
  }

  return createServiceWindow(root, game, {
    key: ({ inventory }, npc, message) => JSON.stringify([npc.stock, inventory.gold, packKey(inventory.pack), inventory.weight, message]),
    build: ({ inventory }, npc, message, run, close) =>
      el(
        'section',
        { class: 'window service-window', role: 'dialog', 'aria-label': '商店' },
        windowHeader(npc.name, close),
        el(
          'dl',
          { class: 'info' },
          el('dt', {}, '金幣'),
          el('dd', { 'data-testid': 'shop-gold' }, String(inventory.gold)),
          el('dt', {}, '負重'),
          el('dd', {}, loadSummary(inventory.weight, inventory.capacity)),
        ),
        el('p', { class: 'message', role: 'status' }, message),
        el('h3', {}, '購買'),
        el(
          'ul',
          { class: 'items' },
          ...npc.stock.map(({ item, price }) =>
            el(
              'li',
              { 'data-testid': 'stock-item' },
              itemName(item),
              el('span', { class: 'kind' }, kindLabels[item.kind]),
              el('span', { class: 'weight' }, `重 ${item.weight}`),
              el('span', { class: 'price' }, `${price} 金幣`),
              button('購買', `購買${item.name}`, () => run({ type: 'buy', itemId: item.id })),
            ),
          ),
        ),
        el('h3', {}, '賣出'),
        el('ul', { class: 'items' }, ...(inventory.pack.length > 0 ? inventory.pack.map(entry => sellRow(npc, entry, run)) : [el('li', { class: 'empty' }, '（背包是空的）')])),
      ),
  })
}
