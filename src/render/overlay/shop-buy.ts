import type { Game } from '../../core/game'
import { itemIcon } from '../art'
import { kindLabels, rarityLabels } from '../item-labels'
import { button, el } from './dom'
import { createItemCard } from './item-card'
import { artIcon, itemName } from './item-parts'
import { purchase, purchaseQuote, shelfOf, shelves, type Listing, type Merchant, type Shelf } from './shop-shelf'
import { stockHint, stockPreview } from './stock-preview'
import './shop-buy.css'

interface Offer {
  listing: Listing
  /** 說明與換裝比較依據的角色狀態，變了才重畫資訊卡。 */
  basis: string
  input: HTMLInputElement
  refresh(): void
  /** 成交後數量回到 1，差額改標成下一次購買。 */
  settle(): void
}

const basisOf = ({ character, classSkills, inventory }: Merchant) => JSON.stringify([
  character?.classId, character?.level, character?.essenceUsed, inventory.equipment, inventory.ammo, classSkills.map(skill => skill.status)])

/** 商店「購買」頁：商品是圖示格，說明、數量與購買都在格子旁的資訊卡。分類、搜尋與捲動位置保留到關店。 */
export function createBuyPage(root: HTMLElement, game: Game, current: () => Merchant | undefined) {
  let shelf: Shelf = '全部'
  let query = ''
  let scroll = 0

  /** 把購買頁放進 panel，回傳每幀更新內容的函式。 */
  return function show(panel: HTMLElement, opened: Merchant): (now: Merchant) => void {
    let now = opened
    let offer: Offer | undefined
    let tiles: { tile: HTMLButtonElement; listing: Listing }[] = []
    let drawn = ''
    let pressed: HTMLButtonElement | undefined
    let anchor: HTMLButtonElement | undefined
    const grid = el('div', { class: 'shop-grid', role: 'group', 'aria-label': '商品' })
    const status = el('div', { class: 'trade-note shop-note', role: 'status' })
    const tip = el('div', { class: 'fb-tip', role: 'tooltip', id: 'stock-tip' })
    const card = createItemCard(root, panel, 'right', () => {
      offer = undefined
      mark()
    })

    function report(text = '', failed = false) {
      status.textContent = text || '雙擊買 1 件，單擊看說明'
      status.classList.toggle('trade-warning', failed)
    }

    function hideTip() {
      anchor?.removeAttribute('aria-describedby')
      anchor = undefined
      tip.remove()
    }

    function peek(tile: HTMLButtonElement, listing: Listing) {
      hideTip()
      const { item, price } = listing
      if (!tile.isConnected || offer?.listing.item.id === item.id) return
      const { reason } = purchaseQuote(now.inventory, listing, 1)
      const hint = stockHint(game, now, item)
      tip.replaceChildren(itemName(item), el('div', {}, price + ' 金幣'), ...(hint ? [el('div', {}, hint)] : []),
        el('strong', { class: reason ? 'loss' : '' }, reason || '雙擊買 1 件'))
      anchor = tile
      tile.setAttribute('aria-describedby', tip.id)
      panel.append(tip)
      const cell = tile.getBoundingClientRect()
      const { width, height } = tip.getBoundingClientRect()
      const beside = panel.getBoundingClientRect().right + 8
      const side = !card.isOpen() && beside + width <= innerWidth - 6
      const above = cell.top - height - 8
      const top = side ? cell.top + (cell.height - height) / 2 : above >= 6 ? above : cell.bottom + 8
      tip.style.left = (side ? beside : Math.min(innerWidth - width - 6, cell.left)) + 'px'
      tip.style.top = Math.max(6, Math.min(innerHeight - height - 6, top)) + 'px'
    }

    function mark() {
      const id = offer?.listing.item.id
      for (const { tile, listing } of tiles) {
        tile.setAttribute('aria-pressed', String(listing.item.id === id))
        tile.dataset.short = String(listing.price > now.inventory.gold)
      }
    }

    function rove(target: HTMLButtonElement) {
      for (const { tile } of tiles) tile.tabIndex = tile === target ? 0 : -1
    }

    function buy(listing: Listing, quantity: number) {
      const latest = panel.isConnected && current()
      if (!latest) return
      const { ok, text } = purchase(game, now, latest, listing, quantity)
      refresh(current() ?? latest)
      if (ok) offer?.settle()
      report(text, !ok)
    }

    function inspect(tile: HTMLButtonElement, listing: Listing, quantity = '1') {
      const { item, price } = listing
      const focused = card.contains(document.activeElement) ? document.activeElement?.getAttribute('aria-label') : undefined
      const { pane, refresh: compare } = stockPreview(game, now, item)
      const held = el('span')
      const input = el('input', { type: 'number', 'aria-label': '數量', min: '1', step: '1', value: quantity })
      const count = () => /^\d+$/.test(input.value) ? Number(input.value) : NaN
      let bought = false
      const change = (value: number) => {
        input.value = String(value)
        edit()
      }
      const less = button('−', '減少數量', () => change(Math.max(1, (count() || 1) - 1)))
      const more = button('+', '增加數量', () => change((count() || 0) + 1))
      const ten = button('+10', '增加十件', () => change(Math.min(purchaseQuote(now.inventory, listing, 1).max, (count() || 0) + 10)))
      const most = button('最大', '最大數量', () => change(purchaseQuote(now.inventory, listing, 1).max))
      const total = el('strong')
      const funds = el('span')
      const load = el('span')
      const reason = el('div', { class: 'ic-reason loss', id: 'buy-reason' })
      const submit = el('button', { type: 'button', class: 'ic-primary', 'aria-label': '購買' + item.name, 'aria-describedby': reason.id }, '購買')
      submit.addEventListener('click', event => {
        // 連點只算一次，要再買一次得重新按。
        if (event.detail <= 1) buy(listing, count())
      })
      input.oninput = edit

      function edit() {
        bought = false
        report()
        refreshOffer()
      }

      function refreshOffer() {
        const { inventory } = now
        const focused = card.contains(document.activeElement) && document.activeElement
        const quantity = count()
        const quote = purchaseQuote(inventory, listing, quantity)
        const previewing = quote.valid && !quote.reason && !bought
        held.textContent = '背包 ' + inventory.pack.reduce((sum, entry) =>
          sum + (entry.item.id === item.id && entry.item.enhancement === item.enhancement ? entry.quantity : 0), 0)
        less.disabled = quantity <= 1
        more.disabled = ten.disabled = quote.max === 0 || quantity >= quote.max
        most.disabled = quote.max === 0 || quantity === quote.max
        submit.disabled = !!quote.reason
        // 停用的按鈕會丟失焦點，接下來的 Tab 就會跑去開背包。
        if (focused instanceof HTMLButtonElement && focused.disabled) card.focus()
        total.textContent = quote.valid ? '合計 ' + quote.cost + ' 金幣' : '合計 —'
        funds.textContent = '金幣 ' + inventory.gold + (previewing ? ' → ' + (inventory.gold - quote.cost) : '')
        load.textContent = '負重 ' + inventory.weight + (previewing ? ' → ' + quote.load : '')
        reason.textContent = quote.reason && bought ? '下次購買　' + quote.reason : quote.reason
        compare?.(now)
      }

      offer = {
        listing, basis: basisOf(now), input, refresh: refreshOffer,
        settle() {
          input.value = '1'
          bought = true
          refreshOffer()
        },
      }
      refreshOffer()
      hideTip()
      card.show(tile, {
        icon: itemIcon(item.id),
        title: el('div', { class: 'ic-title' }, el('strong', { class: 'rarity-' + item.rarity }, item.name),
          el('span', {}, rarityLabels[item.rarity] + ' · ' + kindLabels[item.kind]), el('span', {}, '單價 ' + price + ' · 單重 ' + item.weight)),
        lines: [pane],
        actions: [el('div', { class: 'ic-count' }, less, input, more, ten, most),
          el('div', { class: 'ic-total' }, total, held, funds, load), reason, submit],
      })
      mark()
      if (focused) {
        const same = Array.from(card.actions.querySelectorAll<HTMLElement>('[aria-label]')).find(node => node.getAttribute('aria-label') === focused)
        if (same && !same.matches(':disabled')) same.focus({ preventScroll: true })
        else card.focus()
      }
    }

    function makeTile(listing: Listing) {
      const { item, price } = listing
      const tile = el('button', { type: 'button', class: 'shop-tile rarity-' + item.rarity, 'aria-label': item.name, 'data-testid': 'stock-item', 'data-item': item.id },
        artIcon(itemIcon(item.id)), el('b', {}, price.toLocaleString('zh-TW')))
      tile.addEventListener('click', ({ detail }) => {
        rove(tile)
        if (detail > 1) {
          // 兩下都落在同一格才算雙擊；第三下以後不再成交。
          if (detail === 2 && pressed === tile) buy(listing, 1)
          return
        }
        pressed = detail ? tile : undefined
        // 再點同一格時保留已輸入的數量。
        if (offer?.listing.item.id !== item.id) {
          report()
          inspect(tile, listing)
        }
        if (!detail) card.focus()
      })
      // 捲動後格子會移到游標下，等游標實際移動才預覽。
      tile.onmousemove = () => { if (anchor !== tile) peek(tile, listing) }
      tile.onfocus = () => peek(tile, listing)
      tile.onmouseleave = tile.onblur = () => { if (anchor === tile) hideTip() }
      return { tile, listing }
    }

    function draw() {
      const words = query.trim().toLowerCase()
      const listed = now.npc.stock.filter(({ item }) =>
        (shelf === '全部' || shelfOf(game, item) === shelf) && item.name.toLowerCase().includes(words))
      const signature = JSON.stringify(listed.map(({ item, price }) => [item.id, price]))
      if (signature !== drawn) {
        drawn = signature
        const focused = tiles.find(({ tile }) => tile === document.activeElement)?.listing.item.id
        hideTip()
        // 沿用同一件商品的格子，資訊卡收起時才能把焦點還給它。
        const known = tiles
        tiles = listed.map(entry => known.find(({ listing }) =>
          listing.item.id === entry.item.id && listing.price === entry.price) ?? makeTile(entry))
        grid.replaceChildren(...(tiles.length ? tiles.map(({ tile }) => tile)
          : [el('div', { class: 'trade-empty' }, '查無商品，請改用其他名稱或分類')]))
        const last = tiles.find(({ listing }) => listing.item.id === focused)?.tile
        const home = last ?? tiles.at(0)?.tile
        if (home) rove(home)
        last?.focus({ preventScroll: true })
      }
      if (offer) {
        const { listing, basis, input } = offer
        const same = tiles.find(entry => entry.listing.item.id === listing.item.id)
        if (!same) {
          offer = undefined
          card.close()
        } else if (same.listing.price !== listing.price || basis !== basisOf(now)) inspect(same.tile, same.listing, input.value)
        else offer.refresh()
      }
      mark()
    }

    function refresh(next: Merchant) {
      now = next
      draw()
    }

    function filter() {
      scroll = grid.scrollTop = 0
      report()
      for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.textContent === shelf))
      draw()
    }

    const tabs = shelves.map(name => button(name, name, () => {
      shelf = name
      filter()
    }))
    const search = el('input', { type: 'search', 'aria-label': '搜尋商品', placeholder: '搜尋', value: query })
    const find = () => {
      query = search.value
      filter()
    }
    search.oninput = event => { if (!(event instanceof InputEvent && event.isComposing)) find() }
    search.addEventListener('compositionend', find)

    grid.addEventListener('scroll', () => {
      if (!grid.isConnected) return
      scroll = grid.scrollTop
      hideTip()
    })
    grid.addEventListener('keydown', event => {
      const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length
      const step = new Map([['ArrowLeft', -1], ['ArrowRight', 1], ['ArrowUp', -columns], ['ArrowDown', columns]]).get(event.key)
      if (step === undefined) return
      event.preventDefault()
      event.stopPropagation()
      const next = tiles[tiles.findIndex(({ tile }) => tile === document.activeElement) + step]
      if (!next) return
      rove(next.tile)
      next.tile.focus()
      if (card.isOpen() && offer?.listing.item.id !== next.listing.item.id) {
        report()
        inspect(next.tile, next.listing)
      }
    })

    const top = scroll
    panel.classList.add('buy-open')
    panel.append(el('div', { class: 'trade-tools' }, ...tabs, search), grid, status)
    filter()
    queueMicrotask(() => { if (grid.isConnected) grid.scrollTop = top })
    return refresh
  }
}
