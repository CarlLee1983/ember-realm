import type { Game } from '../../core/game'
import type { SaleLine } from '../../core/shop'
import { isSmith } from '../../data/smith'
import { button, closeButton, el } from './dom'
import { artIcon } from './item-parts'
import { createLiveWindow } from './live-window'
import type { ServiceWindow } from './service-window'
import { createBuyPage } from './shop-buy'
import type { Merchant } from './shop-shelf'
import { showSale, type SaleDesk } from './shop-window'
import { createSmithWindow } from './smith-window'
import './forge-trade.css'

const verbs = { buy: '購買', sell: '賣出', craft: '製作' }
type Mode = keyof typeof verbs

export interface ShopWindow extends ServiceWindow {
  /** 停在「賣出」頁時的賣單，背包格子用它加入或移出道具。 */
  sale(): SaleDesk | undefined
}

/** 切到「賣出」頁時呼叫 openPack，把背包並排打開。 */
export function createForgeShop(root: HTMLElement, game: Game, openPack: () => void): ShopWindow {
  let id = ''
  let mode: Mode = 'buy'
  let revision = 0
  let session = 0
  let desk: SaleDesk | undefined
  let notice = ''
  let scroll = 0
  let focus = ''
  let previous: HTMLElement | undefined
  const lines = new Map<string, SaleLine>()
  const current = (): Merchant | undefined => {
    const snapshot = game.snapshot()
    const npc = snapshot.npcs.find(n => n.id === id && n.inReach)
    return npc && { ...snapshot, npc }
  }
  let smith = createSmithWindow()
  let showBuy = createBuyPage(root, game, current)

  let latest: Merchant | undefined
  let refreshView: ((now: Merchant) => void) | undefined
  const live = createLiveWindow(root, {
    key() {
      const now = current()
      if (!now) return null
      const { npc, inventory, character } = now
      latest = now
      // 購買頁自己更新內容，視窗與資訊卡要一直留著。
      if (mode === 'buy') return JSON.stringify([mode, revision, npc.name])
      // 回血會改變背包內的試穿結果。只比對交易用到的物品、數量和限時狀態，另行更新比較。
      const contents = inventory.pack.map(({ item, quantity, remainingMs }) => [item, quantity, remainingMs === null])
      return JSON.stringify([mode, revision, npc.name, now.trackedRecipeId,
        mode === 'craft' && [character?.classId, character?.level, inventory.equipment, inventory.ammo],
        mode === 'sell' && npc.sellFactor, inventory.gold, inventory.weight, inventory.capacity, contents])
    },
    refresh() { if (latest) refreshView?.(latest) },
    build(close) {
      refreshView = undefined
      desk = undefined
      const now = current()!
      const { inventory, npc } = now
      const active = mode
      const panel = el('section', { class: 'window forge-trade slot-left trade-shop', role: 'dialog', 'aria-label': '商店' })
      const [opened, rendered] = [session, revision]
      const isCurrent = () => panel.isConnected && active === mode && opened === session && rendered === revision
      panel.onkeydown = event => {
        if (['Tab', 'Space', 'Enter', 'NumpadEnter'].includes(event.code)) {
          event.stopPropagation()
          if (event.repeat && event.code !== 'Tab') event.preventDefault()
        }
      }
      if (!focus && previous?.contains(document.activeElement)) focus = (document.activeElement as HTMLElement).dataset.control ?? ''
      previous = panel
      panel.append(el('header', {}, artIcon('illustrations/ui/shop'), el('h2', {}, npc.name), closeButton(close)))
      const workshop = isSmith(id)
      const tabs = el('div', { class: workshop ? 'trade-tabs smith-tabs' : 'trade-tabs' })
      const modes: Mode[] = workshop ? ['buy', 'sell', 'craft'] : ['buy', 'sell']
      for (const tab of modes) {
        const toggle = button(verbs[tab], verbs[tab], () => {
          if (!panel.isConnected || opened !== session) return
          // 玩家關掉背包後，再按一次「賣出」就能叫回來。
          if (tab === active) {
            if (tab === 'sell') openPack()
            return
          }
          session++
          mode = tab
          notice = ''
          focus = tab
          live.refreshNow()
          if (tab === 'sell') openPack()
        })
        toggle.dataset.control = tab
        toggle.setAttribute('aria-pressed', String(active === tab))
        tabs.append(toggle)
      }
      const purse = el('strong', { 'data-testid': 'shop-gold' }, String(inventory.gold))
      const load = el('strong', { 'data-testid': 'shop-weight' }, inventory.weight + ' / ' + inventory.capacity)
      panel.append(el('div', { class: 'shop-nav' }, tabs,
        el('div', { class: 'trade-balances' }, el('span', {}, '金幣 ', purse), el('span', {}, '負重 ', load))))

      if (active === 'craft') {
        panel.classList.add('smith-open')
        refreshView = smith.show(panel, game, now, focus, isCurrent, control => {
          focus = control
          revision++
        })
        focus = ''
        return panel
      }
      const refocus = () => {
        const target = focus && panel.querySelector<HTMLElement>('[data-control="' + CSS.escape(focus) + '"]')
        focus = ''
        if (!target || root.querySelector('.confirm-scrim')) return
        target.focus({ preventScroll: true })
        return target
      }
      if (active === 'buy') {
        const refreshStock = showBuy(panel, now)
        refreshView = next => {
          purse.textContent = String(next.inventory.gold)
          load.textContent = next.inventory.weight + ' / ' + next.inventory.capacity
          refreshStock(next)
        }
        queueMicrotask(() => { if (panel.isConnected) refocus() })
        return panel
      }
      const list = el('div', { class: 'trade-list', 'aria-label': '賣單', role: 'group' })
      list.addEventListener('scroll', () => { if (list.isConnected) scroll = list.scrollTop })
      queueMicrotask(() => {
        if (!panel.isConnected) return
        list.scrollTop = scroll
        const target = refocus()
        if (target && list.contains(target)) target.scrollIntoView({ block: 'nearest' })
      })
      const sale = showSale({ root, game, npcId: id, inventory, factor: npc.sellFactor, lines, list, notice,
        isCurrentSale: isCurrent,
        sameSaleSession: () => opened === session && rendered === revision && !!previous?.isConnected,
        redraw(control, message = '') {
          focus = control
          notice = message
          if (list.isConnected) scroll = list.scrollTop
          revision++
          // 連點背包的下一格時，賣單要已經是新的內容。
          live.refreshNow()
        },
      })
      desk = sale.desk
      panel.classList.add('sale-open')
      panel.append(sale.tools, list, sale.foot)
      return panel
    },
  }, 'left')
  return {
    open(npcId) {
      session++
      smith = createSmithWindow()
      showBuy = createBuyPage(root, game, current)
      lines.clear()
      id = npcId
      mode = 'buy'
      notice = ''
      scroll = 0
      focus = mode
      live.open()
    },
    close: live.close,
    sale: () => live.isOpen() ? desk : undefined,
  }
}
