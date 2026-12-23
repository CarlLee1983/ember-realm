import type { Game, Snapshot } from '../../core/game'
import { enhancedName, type ItemInfo } from '../../core/items'
import { itemIcon } from '../art'
import { closeButton, el } from './dom'
import { createItemCard, type ItemCardContent } from './item-card'
import { artIcon, itemName } from './item-parts'
import { createLiveWindow } from './live-window'
import type { ServiceWindow } from './service-window'
import { stockHint } from './stock-preview'
import { arrowStep, createTileTip, emptyTile, gridCapacity } from './tile-grid'
import { pointerPress, repeatedPress, type PointerPress } from './trade-pointer'
import { createTransferCard, type TransferCard } from './transfer-card'
import { tradeKey, vaultRows, vaultSearch } from './vault-search'
import { depositBan, gather, protectedCount, sameKinds, stackToStore, transfer, type Direction, type Receipt } from './vault-trade'
import './vault.css'

type Stack = { item: ItemInfo; quantity: number }

/** 倉庫開著時，背包格子用它存入道具。 */
export interface VaultDesk {
  /** 存入這種道具的資訊卡；同一種道具沿用同一張，保留輸入中的數量。 */
  card(item: ItemInfo): ItemCardContent
  /** 雙擊一格時整疊存入。 */
  store(stack: Stack, event: MouseEvent): void
  /** 剛成交的連點，不能算到補位的道具上。 */
  echo(event: MouseEvent): boolean
  ban(item: ItemInfo): string
  reserved(item: ItemInfo): number
  gatherable(): number
  gather(): void
  /** 影響背包格子與資訊卡的倉庫內容。 */
  fingerprint(): unknown
}

export interface VaultWindow extends ServiceWindow {
  desk(): VaultDesk | undefined
}

/** 倉庫在左、背包在右並排。openPack 把背包叫到右邊。 */
export function createForgeStorage(root: HTMLElement, game: Game, openPack: () => void): VaultWindow {
  let id = ''
  let desk: VaultDesk | undefined
  let refresh: ((now: Snapshot) => void) | undefined
  const current = () => {
    const snapshot = game.snapshot()
    return snapshot.npcs.some(npc => npc.id === id && npc.inReach) ? snapshot : undefined
  }

  const live = createLiveWindow(root, {
    // 內容由 refresh 就地更新，視窗與資訊卡要一直留著。
    key: () => current() ? id : null,
    refresh() {
      const now = current()
      if (now) refresh?.(now)
    },
    build,
  }, 'left')

  function build(close: () => void) {
    let now = game.snapshot()
    let category = '全部'
    let query = ''
    let drawn = ''
    let press: PointerPress | undefined
    let picked: { key: string; transfer: TransferCard } | undefined
    let draft: { key: string; transfer: TransferCard } | undefined
    let tiles: { key: string; stack: Stack; tile: HTMLButtonElement }[] = []
    const room = el('strong', { 'data-testid': 'storage-slots' })
    const status = el('div', { class: 'trade-note vault-note', role: 'status' })
    const grid = el('div', { class: 'fb-grid', role: 'group', 'aria-label': '倉庫道具', tabindex: '-1' })
    const panel = el('section', { class: 'window forge-trade trade-vault', role: 'dialog', 'aria-label': '倉庫', tabindex: '-1' },
      el('header', {}, el('h2', {}, '倉庫'), el('span', { title: '所有角色共用' }, '共用 ', room, ' 格'), closeButton(close)),
      vaultSearch((kind, text) => {
        category = kind
        query = text
        grid.scrollTop = 0
        report()
        draw()
      }), grid, status)
    const card = createItemCard(root, panel, 'right', () => {
      picked = undefined
      mark()
    })
    const tip = createTileTip(panel, 'vault-tip', card.isOpen)
    new ResizeObserver(() => { drawn = '' }).observe(grid)
    panel.onkeydown = event => {
      if (!['Tab', 'Space', 'Enter', 'NumpadEnter'].includes(event.code)) return
      event.stopPropagation()
      if (event.repeat && event.code !== 'Tab') event.preventDefault()
    }

    function report({ ok, text }: Receipt = { ok: true, text: '雙擊背包道具整疊存入，每次取出 ' + now.storageInfo.withdrawFee + ' 金幣' }) {
      status.textContent = text
      status.classList.toggle('trade-warning', !ok)
    }

    function settle(receipt: Receipt, event?: MouseEvent) {
      if (event) press = pointerPress(event)
      report(receipt)
      live.refreshNow()
      return receipt.ok
    }

    function draftCard(direction: Direction, item: ItemInfo) {
      return createTransferCard(now, direction, item, stockHint(game, now, item) || undefined, (quantity, event) => {
        const latest = current()
        if (!latest || !panel.isConnected || repeatedPress(press, event)) return false
        return settle(transfer(game, latest, direction, item, quantity), event)
      })
    }

    function mark() {
      for (const { key, tile } of tiles) tile.setAttribute('aria-pressed', String(key === picked?.key))
    }

    function rove(target: HTMLButtonElement) {
      for (const { tile } of tiles) tile.tabIndex = tile === target ? 0 : -1
    }

    function inspect({ key, stack, tile }: typeof tiles[number]) {
      if (picked?.key !== key) {
        report()
        picked = { key, transfer: draftCard('withdraw', stack.item) }
      }
      tip.hide()
      card.show(tile, picked.transfer.content)
      mark()
    }

    function makeTile(key: string, stack: Stack) {
      const { item, quantity } = stack
      const tile = el('button', { type: 'button', class: 'fb-tile rarity-' + item.rarity, 'aria-label': enhancedName(item), 'data-testid': 'vault-item' },
        artIcon(itemIcon(item.id)), ...(quantity > 1 ? [el('b', {}, String(quantity))] : []),
        ...(item.enhancement ? [el('small', {}, '+' + item.enhancement)] : []))
      const entry = { key, stack, tile }
      tile.addEventListener('click', event => {
        if (event.detail > 1) {
          if (event.detail === 2) report({ ok: true, text: '取出要收 ' + now.storageInfo.withdrawFee + ' 金幣，請按資訊卡的「取出」' })
          return
        }
        if (repeatedPress(press, event)) return
        rove(tile)
        inspect(entry)
        if (!event.detail) card.focus()
      })
      tip.bind(tile, () => {
        if (!tile.isConnected || picked?.key === key) return
        const hint = stockHint(game, now, item)
        tip.show(tile, itemName(item, quantity), ...(hint ? [el('div', {}, hint)] : []), el('strong', {}, '單擊選擇取出數量'))
      })
      return entry
    }

    function draw() {
      const rows = vaultRows(now.storage, category, query)
      const slots = gridCapacity(grid, rows.length)
      const signature = JSON.stringify([slots, category, query, rows.map(row => [tradeKey(row), row.quantity])])
      if (signature !== drawn) {
        drawn = signature
        const focusedIndex = tiles.findIndex(({ tile }) => tile === document.activeElement)
        const focused = tiles.at(focusedIndex)?.key
        const cardFocused = card.contains(document.activeElement)
        const vacated = tiles.findIndex(({ key }) => key === picked?.key)
        const scroll = grid.scrollTop
        tip.hide()
        const known = tiles
        tiles = rows.map(row => {
          const key = tradeKey(row)
          return known.find(entry => entry.key === key && entry.stack.quantity === row.quantity) ?? makeTile(key, row)
        })
        const filler = Array.from({ length: Math.max(0, slots - tiles.length) }, emptyTile)
        const empty = now.storage.length ? '沒有符合的道具' : '倉庫是空的'
        grid.replaceChildren(...(tiles.length ? [...tiles.map(({ tile }) => tile), ...filler] : [el('div', { class: 'trade-empty' }, empty)]))
        grid.scrollTop = scroll
        const last = focusedIndex >= 0 ? tiles.find(({ key }) => key === focused) ?? tiles[Math.min(focusedIndex, tiles.length - 1)] : undefined
        const home = last ?? tiles.at(0)
        if (home) rove(home.tile)
        if (focusedIndex >= 0) (last?.tile ?? grid).focus({ preventScroll: true })
        if (picked) {
          const same = tiles.find(({ key }) => key === picked?.key)
          if (same) card.show(same.tile, picked.transfer.content)
          else {
            picked = undefined
            card.retire()
            if (cardFocused) (tiles[Math.min(vacated, tiles.length - 1)]?.tile ?? grid).focus({ preventScroll: true })
          }
        }
      }
      picked?.transfer.refresh(now)
      mark()
    }

    refresh = next => {
      now = next
      room.textContent = now.storageInfo.used + ' / ' + now.storageInfo.limit
      draw()
    }

    grid.addEventListener('scroll', tip.hide)
    grid.addEventListener('keydown', event => {
      const step = arrowStep(grid, event.key)
      if (step === undefined) return
      event.preventDefault()
      event.stopPropagation()
      const next = tiles[tiles.findIndex(({ tile }) => tile === document.activeElement) + step]
      if (!next) return
      rove(next.tile)
      next.tile.focus()
      if (card.isOpen()) inspect(next)
    })

    desk = {
      card(item) {
        const key = tradeKey({ item })
        if (draft?.key !== key) draft = { key, transfer: draftCard('deposit', item) }
        draft.transfer.refresh(now)
        return draft.transfer.content
      },
      store({ item, quantity }, event) {
        const latest = current()
        if (!latest) return
        const count = stackToStore(latest, { item, quantity })
        const kept = '追蹤中的配方需要 ' + protectedCount(latest, item) + ' 件，仍想存入請按資訊卡的「存入」'
        settle(count || depositBan(item) ? transfer(game, latest, 'deposit', item, count || quantity) : { ok: false, text: kept }, event)
      },
      echo: event => repeatedPress(press, event),
      ban: depositBan,
      reserved: item => protectedCount(now, item),
      gatherable: () => sameKinds(now).length,
      gather() {
        const latest = current()
        if (latest) settle(gather(game, latest))
      },
      fingerprint() {
        // 用完的道具若再回到背包，要換一張新的資訊卡。
        if (draft && !now.inventory.pack.some(entry => tradeKey(entry) === draft?.key)) draft = undefined
        return [now.trackedRecipeId, now.storageInfo.used, now.storage.map(entry => [tradeKey(entry), entry.quantity])]
      },
    }
    report()
    queueMicrotask(() => { if (panel.isConnected) live.refreshNow() })
    return panel
  }

  return {
    open(npcId) {
      id = npcId
      live.open()
      if (!live.isOpen()) return
      live.refreshNow()
      openPack()
      root.querySelector<HTMLElement>(':scope > .trade-vault')?.focus({ preventScroll: true })
    },
    close: live.close,
    desk: () => live.isOpen() ? desk : undefined,
  }
}
