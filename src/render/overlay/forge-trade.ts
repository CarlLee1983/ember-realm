import { buffItemHint } from '../buff-text'
import type { Game } from '../../core/game'
import { canCarry } from '../../core/encumbrance'
import { isValidQuantity, roundWeight } from '../../core/inventory'
import { enhancedName, isStackable, type ItemInfo } from '../../core/items'
import type { SaleLine } from '../../core/shop'
import { showSale, type SaleDesk } from './shop-window'
import { kindLabels, loadSummary } from '../item-labels'
import { button, el } from './dom'
import { artIcon, itemName } from './item-parts'
import { rejectMessages } from './labels'
import { createLiveWindow } from './live-window'
import type { ServiceWindow } from './service-window'
import { isSmith, reservedFor } from '../../data/smith'
import './forge-trade.css'
import './vault.css'
import { tradeKey as key, vaultRows, vaultSearch } from './vault-search'
import { repeatedPress, pointerPress, type PointerPress } from './trade-pointer'
import { createBuyPage } from './shop-buy'
import type { Merchant } from './shop-shelf'
import { createSmithWindow } from './smith-window'

type Mode = keyof typeof verbs
const verbs = { buy: '購買', sell: '賣出', craft: '製作', deposit: '存入', withdraw: '取出' }
type Row = { item: ItemInfo; quantity: number }

export interface ShopWindow extends ServiceWindow {
  /** 停在「賣出」頁時的賣單，背包格子用它加入或移出道具。 */
  sale(): SaleDesk | undefined
}

/** 切到「賣出」頁時呼叫 openPack，把背包並排打開。 */
export function createForgeShop(root: HTMLElement, game: Game, openPack: () => void): ShopWindow {
  return trade(root, game, ['buy', 'sell'], openPack)
}

export function createForgeStorage(root: HTMLElement, game: Game): ServiceWindow {
  return trade(root, game, ['deposit', 'withdraw'])
}

function trade(root: HTMLElement, game: Game, modes: Mode[], openPack?: () => void): ShopWindow {
  const vault = modes[0] === 'deposit'
  const title = vault ? '倉庫' : '商店'
  let id = ''
  let mode = modes[0]
  let revision = 0
  let saleSession = 0
  let desk: SaleDesk | undefined
  let selected = ''
  let quantity = 1
  let editingQuantity = false
  let notice: string | { receipt: string } = ''
  const noticeText = () => typeof notice === 'string' ? notice : notice.receipt
  let scroll = 0
  let focus = ''
  const lines = new Map<string, SaleLine>()
  let query = ''
  let caret = 0
  let category = '全部'
  let previous: HTMLElement | undefined
  const positions = new Map<Mode, { query:string; category:string; scroll:number }>()
  let lastClick: PointerPress | undefined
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
      const { npc, inventory, storage, storageInfo } = now
      latest = now
      // 購買頁自己更新內容，視窗與資訊卡要一直留著。
      if (mode === 'buy') return JSON.stringify([mode, revision, npc.name])
      const {character} = now
      const preview = mode === 'craft'
      // 回血會改變背包內的試穿結果。只比對交易用到的物品、數量和限時狀態，另行更新比較。
      const contents = inventory.pack.map(({item,quantity,remainingMs}) => [item,quantity,remainingMs === null])
      return JSON.stringify([mode, revision, npc.name, (mode === 'craft' || mode === 'sell' || mode === 'deposit') && now.trackedRecipeId,
        preview && [character?.classId, character?.level, inventory.equipment, inventory.ammo],
        mode === 'sell' && npc.sellFactor, inventory.gold,
        inventory.weight, inventory.capacity, contents, vault && storage, vault && storageInfo])
    },
    refresh() { if (latest) refreshView?.(latest) },
    build(close) {
      refreshView = undefined
      desk = undefined
      const now = current()!
      const { inventory, storage, storageInfo, npc } = now
      const { gold, weight, capacity, pack } = inventory
      const { used, limit, withdrawFee } = storageInfo
      const active = mode
      const verb = verbs[active]
      const incoming = active === 'withdraw'
      const panel = el('section', { class: 'window forge-trade slot-left' + (vault ? ' trade-vault' : ' trade-shop'), role: 'dialog', 'aria-label': title })
      const session = saleSession
      const rendered = revision
      const isCurrent = () => panel.isConnected && active === mode && session === saleSession && rendered === revision
      panel.onkeydown = event => {
        if (['Tab','Space','Enter','NumpadEnter'].includes(event.code)) {
          event.stopPropagation()
          if (event.repeat && event.code !== 'Tab') event.preventDefault()
        }
      }
      if (previous?.contains(document.activeElement)) {
        if (!focus) focus = (document.activeElement as HTMLElement).dataset.control ?? ''
      }
      previous = panel
      panel.append(el('header', {}, artIcon(vault ? 'illustrations/ui/storage' : 'illustrations/ui/shop'), el('h2', {}, npc.name),
        ...(active === 'deposit' ? [el('span',{class:'trade-hint'},'雙擊存 1 件')] : []),
        button('關閉', '關閉', close)))
      const workshop = !vault && isSmith(id)
      const tabs = el('div', { class: workshop ? 'trade-tabs smith-tabs' : 'trade-tabs' })
      for (const tab of workshop ? modes.concat('craft') : modes) {
        const toggle = button(verbs[tab], verbs[tab], () => {
          if (!panel.isConnected || session !== saleSession) return
          // 玩家關掉背包後，再按一次「賣出」就能叫回來。
          if (tab === active) {
            if (tab === 'sell') openPack?.()
            return
          }
          saleSession++
          // 同位置的存入與取出是不同操作。防連點只延續到同頁的下一次重繪。
          lastClick = undefined
          positions.set(active, { query, category, scroll })
          const saved = positions.get(tab)
          query = saved?.query ?? ''
          category = saved?.category ?? '全部'
          scroll = saved?.scroll ?? 0
          mode = tab
          selected = notice = ''
          quantity = 1
          editingQuantity = false
          focus = tab
          // 切到取出後可立刻輸入，不能讓下一個事件落在舊的存入數量欄。
          live.refreshNow()
          if (tab === 'sell') openPack?.()
        })
        toggle.dataset.control = tab
        toggle.setAttribute('aria-pressed', String(active === tab))
        tabs.append(toggle)
      }
      const purse = el('strong', { 'data-testid': vault ? 'storage-gold' : 'shop-gold' }, String(gold))
      const load = el('strong', { 'data-testid': vault ? 'storage-weight' : 'shop-weight' }, vault ? loadSummary(weight, capacity) : weight+' / '+capacity)
      const balances = el('div', { class: 'trade-balances' }, el('span', {}, '金幣 ', purse), el('span', {}, '負重 ', load))
      if (vault) panel.append(el('div', { class:'vault-nav' }, tabs, balances))
      else panel.append(el('div',{class:'shop-nav'},tabs,balances))
      if (vault) panel.append(el('div', { class: 'trade-balances' },
        el('span', {}, '共用倉庫 ', el('strong', { 'data-testid': 'storage-slots' }, used + ' / ' + limit)),
        el('span', { 'data-testid': 'storage-fee' }, '存入免費，取出每次 ' + withdrawFee + ' 金幣')))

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
      const list = el('div', { class: 'trade-list', 'aria-label': active === 'withdraw' ? '倉庫' : active === 'sell' ? '賣單' : '背包', role: 'group' })
      list.addEventListener('scroll', () => { if (list.isConnected) scroll = list.scrollTop })
      queueMicrotask(() => {
        if (!panel.isConnected) return
        list.scrollTop = scroll
        const target = refocus()
        if (target) {
          if (list.contains(target)) {
            if (target.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom) target.scrollIntoView({block:'nearest'})
            if (target.getBoundingClientRect().top < list.getBoundingClientRect().top) target.scrollIntoView({block:'nearest'})
          }
          if (target.dataset.control === 'search' && target instanceof HTMLInputElement) target.setSelectionRange(caret,caret)
        }
      })
      if (active === 'sell') {
        const sale = showSale({ root, game, npcId:id, inventory, factor:npc.sellFactor, lines, list, notice: noticeText(),
          isCurrentSale: isCurrent,
          sameSaleSession: () => session === saleSession && rendered === revision && !!previous?.isConnected,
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
        panel.append(sale.tools,list,sale.foot)
        return panel
      }
      panel.append(vaultSearch(active === 'deposit', category, query, (kind, text, pos) => {
        if (!panel.isConnected || session !== saleSession) return
        category = kind
        query = text
        caret = pos ?? 0
        focus = pos === null ? 'category' : 'search'
        selected = notice = ''
        quantity = 1
        editingQuantity = false
        scroll = 0
        revision++
        // 分類切換後立即接收下一次按鍵，輸入法組字仍沿用逐幀更新。
        if (pos === null) live.refreshNow()
      }))
      const rows: Row[] = vaultRows(incoming ? storage : pack, category, query)
      const row = selected ? rows.find(r => key(r) === selected) : rows.at(0)
      if (row && key(row) !== selected) {
        selected = key(row)
        quantity = 1
        editingQuantity = false
      }
      const action = active
      // 保留原列接收第二下。只有免費存入允許雙擊品名成交。
      let details: HTMLElement | undefined
      let pressed: HTMLButtonElement | undefined
      let first: {choice:HTMLButtonElement; top:number; submit:HTMLButtonElement} | undefined
      const selectRows: ((detail: number, direct?: boolean) => void)[] = []
      const shortcuts = new Map<string, HTMLButtonElement>()
      rows.forEach((r,index) => {
        const { item } = r
        const choice = el('button',{type:'button','aria-label':'選擇'+enhancedName(item)})
        if (r === row) pressed = choice
        function selectRow(detail: number, direct = false) {
          if (!isCurrent() || !choice.isConnected) return
          const start = first
          first = undefined
          if (active === 'deposit' && detail > 1) {
            if (detail === 2 && start?.choice === choice && start.top === list.scrollTop &&
                quantity === 1 && start.submit.isConnected && !start.submit.disabled) {
              const reserved = protectedCount(r)
              if (reserved && r.quantity === reserved) {
                notice = '配方保留 ' + reserved + ' 件。仍想存入時請按「存入」'
                focus = 'row-' + key(r)
                revision++
                return
              }
              start.submit.click()
            }
            return
          }
          // Tab 只移動焦點。方向鍵回到原列時保留手填數量，避免誤存取整疊。
          if (!detail && editingQuantity && key(r) === selected) {
            (direct && !quick.disabled ? quick : choice).focus()
            return
          }
          const previousRow = editingQuantity && rows.find(candidate => key(candidate) === selected)
          selected = key(r)
          notice = ''
          quantity = 1
          editingQuantity = false
          if (previousRow) updateDirect(previousRow)
          scroll = list.scrollTop
          pressed?.setAttribute('aria-pressed','false')
          pressed = choice
          choice.setAttribute('aria-pressed','true')
          choice.onpointerleave = () => { first = undefined }
          details?.remove()
          const submit = showDetails(r)
          if (active === 'deposit' && detail === 1 && submit) first = {choice,top:scroll,submit}
          if (!detail) (direct && !quick.disabled ? quick : choice).focus()
        }
        selectRows.push(selectRow)
        choice.addEventListener('click', event => selectRow(event.detail))
        function moveRow(event: KeyboardEvent) {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          event.stopPropagation()
          const next = index + (event.key === 'ArrowUp' ? -1 : 1)
          selectRows[next]?.(0, event.currentTarget === quick)
        }
        choice.title = buffItemHint(item.id)
        choice.dataset.control = 'row-' + key(r)
        choice.dataset.testid = active + '-item'
        choice.setAttribute('aria-pressed', String(r === row))
        const blocked = !incoming && (item.bound || item.quest)
        const reserved = protectedCount(r)
        const kind = blocked ? item.quest ? '任務' : '綁定' : kindLabels[item.kind]
        choice.append(itemName(item, r.quantity),
          el('span', { class: 'trade-kind' }, reserved ? '保留 ' + reserved : kind),
          el('span', { class: 'trade-rate' }, blocked ? '不可' + verb : '重 ' + item.weight))
        const quick = el('button', { type:'button', class:'trade-direct', 'data-control':'quick-' + key(r) })
        shortcuts.set(key(r),quick)
        choice.onkeydown = quick.onkeydown = moveRow
        // 第二次按下滑鼠時，保留成交後移到品名的焦點，避免 Enter 意外提交下一列。
        quick.onmousedown = event => { if (event.detail > 1) event.preventDefault() }
        updateDirect(r)
        list.append(el('div',{class:'trade-line'}, choice, quick))
      })
      panel.append(list)
      showDetails(row)
      return panel

      function inStorage(r: Row) {
        return storage.filter(entry => key(entry) === key(r)).reduce((sum, entry) => sum + entry.quantity, 0)
      }

      function quote(r: Row, count: number) {
        const {item,quantity:available} = r
        const stored = inStorage(r)
        const valid = isValidQuantity(count) && Number.isSafeInteger(count) && count <= available
        const n = valid ? count : 0
        const cost = incoming ? withdrawFee : 0
        const after = gold - cost
        const load = roundWeight(weight + (incoming ? 1 : -1) * item.weight * n)
        const slots = isStackable(item.kind) ? Number(n > 0 && (incoming ? stored === n : !stored)) : n
        const reason = !incoming && (item.bound || item.quest) ? (item.quest ? '任務道具' : '綁定道具') + '不能' + verb
          : !valid ? '請輸入 1 到 ' + available + ' 的整數'
          : after < 0 ? '金幣不足，還差 ' + -after
          : incoming && !canCarry(weight, item.weight * n, capacity) ? '超出負重上限'
          : active === 'deposit' && used + slots > limit ? '倉庫格數不足' : ''
        return {valid,n,cost,after,load,slots,reason}
      }

      function protectedCount(r: Row) {
        return active === 'deposit' && !r.item.enhancement
          ? Math.min(r.quantity, reservedFor(now.trackedRecipeId, r.item.id)) : 0
      }

      // 列內按鈕預設存取整疊。手動改過數量後，該列的標示與成交量要一起更新。
      function updateDirect(r: Row) {
        const quick = shortcuts.get(key(r))!
        const reserved = protectedCount(r)
        const custom = key(r) === selected && editingQuantity
        const count = custom ? quantity : r.quantity - reserved
        const {reason} = quote(r,count)
        const value = Number.isSafeInteger(count) && (count > 0 || !custom) ? count : '—'
        const label = (incoming ? '取 ' : '存 ') + value
        const note = reserved ? '配方保留 ' + reserved : incoming ? '手續費 ' + withdrawFee + ' 金幣' : ''
        const protectedStock = reserved && count > r.quantity - reserved
        quick.textContent = label
        quick.setAttribute('aria-label', [label, enhancedName(r.item), note].join(' ').trim())
        quick.disabled = !!reason || !!protectedStock
        quick.title = protectedStock || (!count && !custom) ? note : reason || note
        quick.onclick = event => transact(r, count, quick, event)
      }

      function transact(r: Row, count: number, control: HTMLButtonElement, event: MouseEvent) {
        if (!isCurrent() || !control.isConnected || control.disabled) return
        if (repeatedPress(lastClick, event)) return
        const latest = current()
        if (!latest) return
        const { item } = r
        const stock = (incoming ? latest.storage : latest.inventory.pack).filter(entry => key(entry) === key(r))
        if (latest.inventory.gold !== gold || latest.inventory.capacity !== capacity || latest.inventory.weight !== weight ||
            latest.storageInfo.withdrawFee !== withdrawFee || latest.storageInfo.used !== used ||
              latest.storageInfo.limit !== limit || latest.trackedRecipeId !== now.trackedRecipeId ||
              (!incoming && stock.some(entry => entry.item.bound || entry.item.quest)) ||
              stock.reduce((sum,entry) => sum + entry.quantity, 0) !== r.quantity) {
          notice = '交易內容已變動，請重新確認'
          revision++
          return
        }
        control.disabled = true
        const result = game.dispatch({ type: action, itemId: item.id, enhancement: item.enhancement, quantity: count })
        lastClick = pointerPress(event)
        revision++
        selected = key(r)
        notice = result.ok ? { receipt: '已' + verb + ' ' + enhancedName(item) + ' ×' + count } : rejectMessages[result.reason]
        scroll = list.scrollTop
        quantity = 1
        editingQuantity = false
        focus = 'row-' + selected
        if (result.ok && count === r.quantity) {
          const index = rows.indexOf(r)
          const next = rows[index + 1] ?? rows[index - 1]
          // 清空列表後，只有主動搜尋過才回到輸入欄，否則仍可用遊戲快捷鍵。
          focus = next ? 'row-' + key(next) : query.trim() ? 'search' : active
          if (focus === 'search') caret = query.length
        }
      }

      function showDetails(row?: Row) {
        const status = el('div', { class: 'trade-note', role: 'status' }, noticeText())
        if (!row) {
          if (rows.length) {
            details = el('div', { class: 'trade-prompt' }, status, el('span', {}, '請選擇下一件要' + verb + '的道具'))
            panel.append(details)
            return
          }
          list.append(el('div', { class: 'trade-empty' }, query || category !== '全部' ? '找不到符合的道具，請調整搜尋或分類。' :
            active === 'withdraw' ? '倉庫是空的，請先從背包存入道具。' : '背包是空的，沒有可' + verb + '的道具。'))
          panel.append(el('div', {class:'trade-prompt'}, status))
          return
        }

        const selectedRow = row
        const { item } = row
        const name = enhancedName(item)
        const held = pack.filter(r => key(r) === key(row)).reduce((sum, r) => sum + r.quantity, 0)
        const stored = inStorage(row)
        const max = row.quantity
        const input = el('input', { type: 'number', 'aria-label': '數量', min: '1', value: String(quantity), step: '1' })
        function change(n: number) {
          if (!input.isConnected || !isCurrent()) return
          first = undefined
          lastClick = undefined
          editingQuantity = true
          notice = ''
          quantity = n
          input.value = String(n)
          refresh()
        }
        input.oninput = () => {
          if (!input.isConnected || !isCurrent()) return
          first = undefined
          lastClick = undefined
          editingQuantity = true
          notice = ''
          quantity = /^\d+$/.test(input.value) ? input.valueAsNumber : NaN
          refresh()
        }
        const less = button('−', '減少數量', () => change(Math.max(1, (quantity || 1) - 1)))
        const more = button('+', '增加數量', () => change((quantity || 0) + 1))
        const all = button('全部', '選取全部數量', () => change(max))
        const summary = el('div', { class: 'trade-summary' })
        const amount = el('strong')
        const submit = el('button', {type:'button', 'aria-label':verb + name}, verb)
        submit.addEventListener('click',event => transact(row, quantity, submit, event))
        submit.className = 'trade-submit'
        const controls = [less,input,more,all,submit]
        controls.forEach((control,i) => { control.dataset.control = 'amount-' + i })
        const hint = buffItemHint(item.id)
        const foot = el('div', { class: 'trade-foot' },
          el('div', { class:'vault-item' }, itemName(item), el('span', {}, kindLabels[item.kind] + '　單重 ' + item.weight)),
          ...(hint ? [el('div', { class:'trade-hint' }, hint)] : []),
          el('div', { class: 'trade-count' }, el('span',{},'數量'), less, input, more, all, amount),
          summary, el('div', { class: 'trade-action' }, status, submit))
        details = foot
        panel.append(foot)

        function refresh() {
          const {valid,n,cost,after,load,slots,reason} = quote(selectedRow, quantity)
          updateDirect(selectedRow)
          submit.textContent = valid ? verb + ' ' + n : verb
          less.disabled = quantity <= 1
          more.disabled = quantity >= max
          all.disabled = quantity === max
          submit.disabled = Boolean(reason)
          amount.textContent = !valid ? '' : active === 'deposit' ? '免費' :
            '手續費 ' + cost + ' 金幣'
          // 成交後顯示實際餘額，重新選擇或編輯數量才預覽下一筆交易。
          const completed = typeof notice !== 'string'
          const balance = (label: string, current: number, next: number) =>
            el('span', {}, label + ' ' + current + (completed ? '' : ' → ' + next))
          const funds = balance('金幣', gold, after)
          const loadLine = balance('負重', weight, load)
          status.textContent = !completed && reason ? reason : noticeText()
          status.classList.toggle('trade-warning', !completed && Boolean(reason))
          let warning: HTMLElement = status
          if (completed && reason) {
            warning = el('strong', {}, reason)
            funds.replaceChildren('下次' + verb + '　', warning)
            funds.classList.add('trade-warning')
          }
          if (active === 'withdraw' && gold < withdrawFee) warning.dataset.testid = 'storage-broke'
          const delta = incoming ? n : -n
          summary.replaceChildren(balance('背包', held, held + delta),
            balance('倉庫', stored, stored - delta),
            balance('格數', used, incoming ? used - slots : used + slots),
            loadLine, funds)
        }
        refresh()
        return submit
      }
    },
  }, 'left')
  return {
    open(npcId) {
      saleSession++
      positions.clear()
      lastClick = undefined
      smith = createSmithWindow()
      showBuy = createBuyPage(root, game, current)
      lines.clear()
      query = ''
      category = '全部'
      id = npcId
      mode = modes[0]
      selected = notice = ''
      quantity = 1
      editingQuantity = false
      scroll = 0
      focus = mode
      live.open()
    },
    close: live.close,
    sale: () => live.isOpen() ? desk : undefined,
  }
}
