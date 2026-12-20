import type { Game } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import { enhancedName } from '../../core/items'
import { isSaleJunk, previewSale, sellPrice, type SaleLine } from '../../core/shop'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import './sale-list.css'
import { itemIcon } from '../art'
import { artIcon, itemName } from './item-parts'
import { rejectMessages } from './labels'
import { saleFilter, type SaleFilter } from './sale-filter'
import { showSalePreview } from './sale-preview'
import { pointerPress, repeatedPress, type PointerPress } from './trade-pointer'
import type { RefreshComparison } from './trade-preview'
import { saleRows } from './trade-selection'

interface SaleView {
  root: HTMLElement
  game: Game
  npcId: string
  inventory: InventorySnapshot
  factor: number
  lines: Map<string, SaleLine>
  filterSale: SaleFilter & { inspected?: string; lastQuickClick?: PointerPress }
  list: HTMLElement
  notice: string
  isCurrentSale: () => boolean
  sameSaleSession: () => boolean
  redraw: (focus: string, notice?: string) => void
}

/** Keep a fixed quantity and quote per stack, even if a new snapshot adds items. */
export function showSale({root, game, npcId, inventory, factor, lines, list, notice, filterSale, isCurrentSale, sameSaleSession, redraw}: SaleView) {
  list.classList.add('sale-list')
  const {pack, gold, weight} = inventory
  const {trackedRecipeId} = game.snapshot()
  const rows = saleRows(pack, trackedRecipeId)
  const usesReserved = (stock: typeof rows) => stock.some(row =>
    row.reserved > 0 && (lines.get(row.key)?.quantity ?? 0) > row.available)
  const junk = rows.filter(row => row.available > 0 && isSaleJunk(row, factor))
  const quote = ({item}: typeof rows[number], quantity: number): SaleLine => ({
    itemId: item.id, enhancement: item.enhancement, quantity, unitPrice: sellPrice(item, factor),
  })
  const filter = saleFilter(filterSale, () => {
    first = undefined
    notice = ''
    list.scrollTop = 0
    showVisible()
    refresh()
  })
  const pick = button('全選雜物', '全選可售雜物', () => {
    if (!isCurrentSale()) return
    for (const row of junk) if (filter.visible.has(row.key)) lines.set(row.key, quote(row, row.available))
    redraw('junk')
  })
  pick.dataset.control = 'junk'
  const clear = button('清空', '清空', () => {
    if (!isCurrentSale()) return
    lines.clear()
    redraw('sell')
  })
  clear.dataset.control = 'clear'
  const tools = el('div', {class:'trade-tools sale-tools'}, filter.search,filter.category,pick)
  const status = el('div',{class:'trade-note',role:'status'})
  const totals = el('div',{class:'trade-meta'})
  const summary = el('div',{class:'trade-summary'})
  type Row = typeof rows[number]
  const submit = button('賣出所選', '賣出所選道具', () => checkout())
  function checkout(quick?: Row, direct = false) {
    if ((!quick && submit.disabled) || !isCurrentSale() || root.querySelector('.confirm-scrim')) return
    if (quick) {
      const line = lines.get(quick.key)
      if (line && (!Number.isSafeInteger(line.quantity) || line.quantity < 1 ||
          line.quantity > quick.available || line.unitPrice !== sellPrice(quick.item, factor) ||
          line.itemId !== quick.item.id || line.enhancement !== quick.item.enhancement)) return
    }
    const selected = [...lines.entries()]
    const batch = quick ? [quote(quick,1)] : selected.map(([,line]) => line)
    const preview = previewSale(inventory, batch, factor)
    if (!preview.ok) {
      status.textContent = rejectMessages[preview.reason]
      return
    }
    if (!quick && usesReserved(rows)) return refresh()
    let finished = false
    const run = () => {
      // Unrelated timed items can expire while a dialog is open and replace the panel.
      // Only this confirmation may survive a replacement, after rechecking the quote.
      if (finished || !sameSaleSession()) return
      finished = true
      const latest = game.snapshot()
      const merchant = latest.npcs.find(npc => npc.id === npcId && npc.inReach)
      const stock = saleRows(latest.inventory.pack, latest.trackedRecipeId)
      const currentRow = quick && stock.find(row => row.key === quick.key)
      if (!merchant || merchant.sellFactor !== factor ||
          !previewSale(latest.inventory,batch,factor).ok ||
          (quick && (!currentRow?.available || currentRow.quantity !== quick.quantity)) ||
          latest.trackedRecipeId !== trackedRecipeId ||
          (!quick && trackedRecipeId && usesReserved(stock)) ||
          lines.size !== selected.length || selected.some(([key,line]) => lines.get(key) !== line)) {
        const current = root.querySelector<HTMLElement>('.trade-shop .trade-note')
        if (current) current.textContent = '交易資料已變動，請重新確認賣單'
        return
      }
      if (!quick && submit.disabled) return
      submit.disabled = true
      const result = game.dispatch({type:'sell-batch',npcId,lines:batch})
      if (quick) {
        const previous = lines.get(quick.key)
        if (result.ok && previous) {
          if (previous.quantity === 1) lines.delete(quick.key)
          else lines.set(quick.key, {...previous, quantity:previous.quantity - 1})
        }
        let focusRow: Row | undefined = quick
        if (result.ok && quick.available === 1) {
          // 售罄或只剩保留量時，從下一個可操作列接續，末列才往前找。
          const index = rows.indexOf(quick)
          const available = (row: Row) => filter.visible.has(row.key) && filter.entries.get(row.key)?.sellable
          focusRow = rows.slice(index + 1).find(available) ?? rows.slice(0,index).reverse().find(available)
          filterSale.inspected = focusRow?.key
        }
        const focus = focusRow ? (direct ? 'quick-' : '') + focusRow.key
          : filterSale.query.trim() ? 'sale-search' : 'sell'
        redraw(focus, result.ok ? '已賣出 ' + enhancedName(quick.item) + ' ×1，獲得 ' + preview.gold + ' 金幣' : rejectMessages[result.reason])
        return
      }
      if (result.ok) lines.clear()
      redraw('sell', result.ok ? '已賣出 ' + batch.length + ' 種道具，獲得 ' +
        batch.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) + ' 金幣' : rejectMessages[result.reason])
    }
    const enhanced = batch.filter(line => line.enhancement > 0)
    if (!enhanced.length) return run()
    const names = enhanced.map(line => {
      const row = rows.find(({item}) => item.id === line.itemId && item.enhancement === line.enhancement)!
      return enhancedName(row.item) + ' ×' + line.quantity
    })
    const question = quick ? '確定只賣出這一件嗎？' : '確定賣出這批 ' + batch.length + ' 種道具嗎？'
    confirmDialog(root, {label:'確認賣出',
      text:names.join('、') + ' 已經強化過，強化不會折算。' + question,
      onConfirm:run})
    const prompt = root.querySelector<HTMLElement>('.confirm-scrim')!
    prompt.querySelector('button')?.focus()
    const restore = new MutationObserver(() => {
      if (prompt.isConnected) return
      finished = true
      restore.disconnect()
      if (!isCurrentSale()) return
      const target = quick ? root.querySelector<HTMLElement>('.trade-shop [data-control="' + CSS.escape((direct ? 'quick-' : '') + quick.key) + '"]') :
        root.querySelector<HTMLElement>('.trade-shop .trade-submit')
      target?.focus({preventScroll:true})
    })
    restore.observe(root,{childList:true})
  }
  submit.className = 'trade-submit'
  submit.dataset.control = 'checkout'
  const receipt = el('div',{class:'sale-receipt'}, el('strong', {}, '賣單明細'))
  const empty = el('span',{},'尚未勾選道具')
  receipt.append(empty)
  const foot = el('div',{class:'trade-foot'}, totals, receipt, summary,
    el('div',{class:'trade-action'},status,clear,submit))
  function refresh() {
    const batch = [...lines.values()]
    const result = usesReserved(rows) ? {ok:false,reason:'material-reserved'} as const :
      batch.length ? previewSale(inventory, batch, factor) : null
    const reason = result && !result.ok && result.reason === 'material-reserved' ? '製作材料已保留，請調整賣單或取消追蹤' :
      result && !result.ok ? rejectMessages[result.reason] +
      (result.reason === 'price-changed' || result.reason === 'item-not-found' ? '，請清空後重選' : '') : ''
    const count = batch.reduce((sum,line) => sum + (Number.isSafeInteger(line.quantity) && line.quantity > 0 ? line.quantity : 0),0)
    const chosen = rows.filter(row => lines.has(row.key))
    const name = chosen.length === 1 ? enhancedName(chosen[0].item) : '所選道具'
    submit.setAttribute('aria-label','賣出'+name)
    empty.hidden = !!lines.size
    clear.disabled = !lines.size
    const filtered = !!filterSale.query.trim() || filterSale.category !== '全部'
    pick.textContent = filtered ? '選可見雜物' : '全選雜物'
    pick.setAttribute('aria-label',filtered ? '全選篩選出的可售雜物' : '全選可售雜物')
    pick.disabled = !junk.some(row => filter.visible.has(row.key))
    submit.disabled = !result?.ok
    totals.replaceChildren(el('span',{},'已選 '+lines.size+' 種／'+count+' 件'),
      ...filter.hiddenCount(chosen), el('strong',{},'賣得 '+(result ? result.ok ? result.gold : '—' : 0)+' 金幣'))
    summary.replaceChildren(el('span',{},'金幣 '+gold+' → '+(result?.ok ? gold+result.gold : gold)),
      el('span',{},'負重 '+weight+' → '+(result?.ok ? result.weight : weight)))
    const hint = rows.some(row => row.reserved) ? '取消追蹤配方即可出售保留材料' : ''
    status.textContent = [notice,reason].filter(Boolean).join('。') || hint ||
      (lines.size ? '雙擊已選道具，賣單扣 1 件' : '點選道具加入賣單，可逐項調整數量')
    status.classList.toggle('trade-warning',!!reason)
  }
  const preview = el('div',{class:'gear-preview sale-preview',role:'region','aria-label':'賣出道具說明',
    tabindex:'0','data-testid':'sale-preview','data-control':'preview'})
  const inspections = new Map<string, () => void>()
  let highlighted: HTMLElement | undefined
  let compare: RefreshComparison | undefined
  function showVisible() {
    const saved = filterSale.inspected
    const key = saved && filter.visible.has(saved) ? saved :
      rows.find(row => filter.visible.has(row.key) && filter.entries.get(row.key)?.sellable)?.key ??
      rows.find(row => filter.visible.has(row.key))?.key
    if (key) return inspections.get(key)!()
    if (highlighted) highlighted.dataset.inspected = 'false'
    highlighted = compare = filterSale.inspected = undefined
    preview.replaceChildren(rows.length ? '沒有符合的道具' : '背包是空的')
  }
  // Only consecutive pointer clicks on the same item may quick-sell.
  let first: {key:string; before?:SaleLine; after?:SaleLine; scroll:number} | undefined
  for (const row of rows) {
    const {item, key, available:quantity, reserved} = row
    const label = enhancedName(item)
    const price = sellPrice(item, factor)
    const blocked = item.quest ? '任務道具' : row.remainingMs !== null ? '限時道具' : item.bound ? '綁定道具' : price <= 0 ? '無賣價' : ''
    const choice = el('button',{type:'button','aria-label':'選擇'+label})
    choice.addEventListener('click', event => {
      if (!choice.isConnected || choice.hidden || choice.disabled || !isCurrentSale()) return
      inspect()
      const detail = event.detail
      const start = first
      first = undefined
      const before = lines.get(key)
      if (detail > 1) {
        if (detail !== 2 || start?.key !== key || start.scroll !== list.scrollTop ||
            start.after !== before || !quantity) return
        if (start.before) lines.set(key, start.before)
        else lines.delete(key)
        update()
        checkout(row)
        return
      }
      if (before) lines.delete(key)
      else lines.set(key, quote(row, 1))
      notice = ''
      update()
      if (detail === 1) first = {key,before,after:lines.get(key),scroll:list.scrollTop}
      else editor?.scrollIntoView({block:'nearest'})
    })
    choice.dataset.control = key
    choice.dataset.testid = 'sell-item'
    const protection = reserved ? '保留 ' + reserved + '／可售 ' + quantity : ''
    if (protection) {
      choice.title = protection + '，取消追蹤配方即可解除保留'
      choice.setAttribute('aria-label', '選擇' + label + '，' + choice.title)
    }
    const group = el('div',{class:'sale-row',role:'group','aria-label':label+' 賣出數量'})
    const unitPrice = blocked || '單價 '+price+' 金幣'
    function inspect() {
      if (group.hidden || highlighted === group) return
      if (highlighted) highlighted.dataset.inspected = 'false'
      highlighted = group
      group.dataset.inspected = 'true'
      filterSale.inspected = key
      compare = showSalePreview(game,preview,row,unitPrice + (protection ? ' · ' + protection : ''))
    }
    inspections.set(key,inspect)
    group.onpointerenter = inspect
    group.addEventListener('focusin',inspect)
    const name = el('span',{class:'sale-label rarity-'+item.rarity},label,el('span',{class:'sale-held'},' ×'+row.quantity))
    choice.append(artIcon(itemIcon(item.id)),el('span',{class:'sale-info'},name,
      el('span',{class:'sale-price'},unitPrice, ...(protection ? [' · '+protection] : []))))
    group.append(choice)
    list.append(group)
    let editor: HTMLElement | undefined
    let entry: HTMLElement | undefined
    filter.entries.set(key, {
      choice, label, sellable: !blocked && quantity > 0, junk: junk.includes(row),
      show(visible) { group.hidden = choice.hidden = !visible },
    })
    function update() {
      editor?.remove()
      entry?.remove()
      entry = undefined
      const buttons = drawLine()
      refresh()
      return buttons
    }
    drawLine()
    function drawLine() {
      const line = lines.get(key)
      const selected = line?.quantity ?? 0
      const editable = !blocked && quantity > 0 && (quantity > 1 || (!!line && selected !== 1))
      const field = editable ? el('input',{type:'number',min:'0',max:String(quantity),value:String(selected),
        'aria-label':label+' 數量'}) : null
      const display = field ?? el('span',{class:'sale-value'},String(selected))
      const count = () => lines.get(key)?.quantity || 0
      const less = button('−','減少數量',()=>change(Math.max(0,count()-1)))
      const more = button('+','增加數量',()=>change(Math.min(quantity,count()+1)))
      const ten = button('+10','增加十件',()=>change(Math.min(quantity,count()+10)))
      ten.className = 'sale-ten'
      const all = button('全','選取全部數量',()=>change(quantity))
      all.title = '全選可售數量'
      const controls = [less,display,more,ten,all]
      controls.forEach((control,i) => { control.dataset.control = key+'-'+i })
      const stepper = el('div',{class:'sale-stepper'},...controls)
      editor = stepper
      const quick = el('button', {type:'button', class:'sale-quick', 'aria-label':'快賣一件 '+label,
        'data-control':'quick-'+key}, '賣 1')
      quick.addEventListener('click', event => {
        // 售罄重繪後，第二下可能落在遞補上來的另一件道具。
        if (!quick.isConnected || group.hidden || quick.disabled || !isCurrentSale()) return
        if (repeatedPress(filterSale.lastQuickClick, event)) return
        filterSale.lastQuickClick = pointerPress(event)
        first = undefined
        checkout(row, true)
      })
      quick.onkeydown = event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
        event.preventDefault()
        event.stopPropagation()
        if (!isCurrentSale() || group.hidden || quick.disabled || !quick.isConnected) return
        const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>('.sale-row:not([hidden]) .sale-quick:enabled'))
        buttons[buttons.indexOf(quick) + (event.key === 'ArrowUp' ? -1 : 1)]?.focus()
      }
      stepper.append(quick)
      group.append(stepper)
      if (field) {
        const selectZero = () => { if (field.value === '0') field.select() }
        field.onfocus = field.onclick = selectZero
        field.onwheel = event => { if (document.activeElement === field) event.preventDefault() }
        const read = () => {
          change(/^\d+$/.test(field.value) ? field.valueAsNumber : NaN, true)
          selectZero()
        }
        field.oninput = event => {
          if (event instanceof InputEvent && event.isComposing) change(NaN, true)
          else read()
        }
        field.addEventListener('compositionend', read)
      }
      function addEntry() {
        const edit = button('',(quantity ? '調整' : '移除')+label, () => {
          if (!edit.isConnected || !isCurrentSale()) return
          if (!quantity) {
            lines.delete(key)
            redraw('sell')
            return
          }
          if (choice.hidden) filter.reset()
          const target = field ?? choice
          target.focus()
          target.scrollIntoView({block:'nearest'})
        })
        edit.dataset.control = 'edit-' + key
        entry = edit
        receipt.append(edit)
      }
      function sync(n:number) {
        const line = lines.get(key)
        choice.disabled = !!blocked || (!quantity && !line)
        choice.setAttribute('aria-pressed', String(!!line))
        group.dataset.selected = String(!!line)
        if (line && !entry) addEntry()
        if (!line && entry) {
          entry.remove()
          entry = undefined
        }
        quick.disabled = !!blocked || !quantity || (!!line && (!Number.isSafeInteger(n) || n < 1 || n > quantity))
        less.disabled = !line
        more.disabled = ten.disabled = !quantity || !!blocked || n>=quantity
        all.disabled = !quantity || !!blocked || n===quantity
        if (entry && line) {
          const value = Number.isSafeInteger(n) && n>0 && n<=quantity ? n*line.unitPrice+' 金幣' : '—'
          entry.replaceChildren(itemName(item,n), el('span',{},quantity ? value : '已保留，移除'))
        }
      }
      function change(n:number, typing = false) {
        if (!stepper.isConnected || group.hidden || !isCurrentSale()) return
        inspect()
        first = undefined
        notice = ''
        const line = lines.get(key)
        if (n === 0) lines.delete(key)
        else lines.set(key, line ? {...line,quantity:n} : quote(row,n))
        if (!typing && (!line || n === 0)) {
          const active = document.activeElement
          const buttons = update()
          if (active && controls.some(control => control === active)) {
            const next = active === more ? buttons.more : active === ten ? buttons.ten : choice
            const target = next.disabled ? choice : next
            target.focus({preventScroll:true})
          }
          return
        }
        if (field && field.valueAsNumber !== n && Number.isFinite(n)) field.value = String(n)
        sync(n)
        refresh()
      }
      sync(selected)
      return {more, ten}
    }
  }
  filter.apply()
  list.append(filter.empty)
  if (!rows.length) list.append(el('div',{class:'trade-empty'},'背包是空的'))
  refresh()
  showVisible()
  const refreshPreview: RefreshComparison = now => compare?.(now)
  return {tools,foot,preview,refreshPreview}
}
