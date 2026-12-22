import type { Game } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import { enhancedName, isStackable, type ItemInfo } from '../../core/items'
import { isSaleJunk, previewSale, sellPrice, type SaleLine } from '../../core/shop'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import './sale-list.css'
import { itemIcon } from '../art'
import { artIcon } from './item-parts'
import { rejectMessages } from './labels'
import { saleRows } from './trade-selection'
import { tradeKey } from './vault-search'

/** 商店停在「賣出」頁時，背包格子透過它加入或移出賣單。 */
export interface SaleDesk {
  /** 賣單裡這種道具的數量；手動輸入的數量無效時算 0。 */
  count(item: ItemInfo): number
  /** 單價與不能賣的原因。 */
  offer(item: ItemInfo): { price: number; blocked?: string }
  /** 堆疊道具放入整疊可售數量，裝備一次一件。 */
  add(item: ItemInfo): void
  remove(item: ItemInfo): void
}

interface SaleView {
  root: HTMLElement
  game: Game
  npcId: string
  inventory: InventorySnapshot
  factor: number
  lines: Map<string, SaleLine>
  list: HTMLElement
  notice: string
  isCurrentSale: () => boolean
  sameSaleSession: () => boolean
  redraw: (focus: string, notice?: string) => void
}

/** 賣單保留每種道具加入時的數量與報價，之後庫存增加也不會多賣。 */
export function showSale({root, game, npcId, inventory, factor, lines, list, notice, isCurrentSale, sameSaleSession, redraw}: SaleView) {
  list.classList.add('sale-list')
  const {pack, gold, weight} = inventory
  const {trackedRecipeId} = game.snapshot()
  const rows = saleRows(pack, trackedRecipeId)
  type Row = typeof rows[number]
  const rowOf = (item: ItemInfo) => rows.find(row => row.key === tradeKey({item}))
  const usesReserved = (stock: Row[]) => stock.some(row =>
    row.reserved > 0 && (lines.get(row.key)?.quantity ?? 0) > row.available)
  const junk = rows.filter(row => row.available > 0 && isSaleJunk(row, factor))
  const quote = ({item}: Row, quantity: number): SaleLine => ({
    itemId: item.id, enhancement: item.enhancement, quantity, unitPrice: sellPrice(item, factor),
  })
  const blockedReason = ({item, remainingMs, available}: Row) =>
    item.quest ? '任務道具不能賣' : remainingMs !== null ? '限時道具不能賣' : item.bound ? '綁定道具不能賣'
      : sellPrice(item, factor) <= 0 ? '商人不收這件道具' : !available ? '製作材料已保留，取消追蹤配方即可出售' : undefined
  const counted = (key: string) => {
    const quantity = lines.get(key)?.quantity ?? 0
    return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0
  }
  function put(key: string, line: SaleLine | undefined, focus = '') {
    if (!isCurrentSale() || root.querySelector('.confirm-scrim')) return
    if (line) lines.set(key, line)
    else lines.delete(key)
    redraw(focus)
  }

  const desk: SaleDesk = {
    count: item => counted(tradeKey({item})),
    offer(item) {
      const row = rowOf(item)
      return {price: sellPrice(item, factor), blocked: row && blockedReason(row)}
    },
    add(item) {
      const row = rowOf(item)
      if (!row || blockedReason(row)) return
      put(row.key, quote(row, isStackable(item.kind) ? row.available : Math.min(row.available, counted(row.key) + 1)))
    },
    remove(item) {
      const row = rowOf(item)
      if (!row) return
      const left = isStackable(item.kind) ? 0 : counted(row.key) - 1
      put(row.key, left > 0 ? quote(row, left) : undefined)
    },
  }

  const pick = button('全選雜物', '全選可售雜物', () => {
    if (!isCurrentSale()) return
    for (const row of junk) lines.set(row.key, quote(row, row.available))
    redraw('junk')
  })
  pick.dataset.control = 'junk'
  pick.disabled = !junk.length
  const clear = button('清空', '清空', () => {
    if (!isCurrentSale()) return
    lines.clear()
    redraw('sell')
  })
  clear.dataset.control = 'clear'
  clear.disabled = !lines.size
  const tools = el('div', {class:'trade-tools sale-tools'}, el('strong', {}, '賣單'), pick, clear)
  const status = el('div',{class:'trade-note',role:'status'})
  const totals = el('div',{class:'trade-meta'})
  const summary = el('div',{class:'trade-summary'})
  const submit = button('賣出所選', '賣出所選道具', checkout)
  submit.className = 'trade-submit'
  submit.dataset.control = 'checkout'
  const foot = el('div',{class:'trade-foot'}, totals, summary, el('div',{class:'trade-action'},status,submit))

  function checkout() {
    if (submit.disabled || !isCurrentSale() || root.querySelector('.confirm-scrim')) return
    const selected = [...lines.entries()]
    const batch = selected.map(([,line]) => line)
    const preview = previewSale(inventory, batch, factor)
    if (!preview.ok || usesReserved(rows)) return refresh()
    let finished = false
    const run = () => {
      // 確認期間其他限時道具可能到期並重建視窗，成交前重新核對同一張賣單。
      if (finished || !sameSaleSession()) return
      finished = true
      const latest = game.snapshot()
      const merchant = latest.npcs.find(npc => npc.id === npcId && npc.inReach)
      if (!merchant || merchant.sellFactor !== factor ||
          !previewSale(latest.inventory,batch,factor).ok ||
          latest.trackedRecipeId !== trackedRecipeId ||
          usesReserved(saleRows(latest.inventory.pack, latest.trackedRecipeId)) ||
          lines.size !== selected.length || selected.some(([key,line]) => lines.get(key) !== line)) {
        const current = root.querySelector<HTMLElement>('.trade-shop .trade-note')
        if (current) current.textContent = '交易資料已變動，請重新確認賣單'
        return
      }
      submit.disabled = true
      const result = game.dispatch({type:'sell-batch',npcId,lines:batch})
      if (result.ok) lines.clear()
      redraw('sell', result.ok ? '已賣出 ' + batch.length + ' 種道具，獲得 ' + preview.gold + ' 金幣' : rejectMessages[result.reason])
    }
    const enhanced = batch.filter(line => line.enhancement > 0)
    if (!enhanced.length) return run()
    const names = enhanced.map(line => {
      const row = rows.find(({item}) => item.id === line.itemId && item.enhancement === line.enhancement)!
      return enhancedName(row.item) + ' ×' + line.quantity
    })
    confirmDialog(root, {label:'確認賣出',
      text:names.join('、') + ' 已經強化過，強化不會折算。確定賣出這批 ' + batch.length + ' 種道具嗎？',
      onConfirm:run})
    const prompt = root.querySelector<HTMLElement>('.confirm-scrim')!
    const restore = new MutationObserver(() => {
      if (prompt.isConnected) return
      finished = true
      restore.disconnect()
      if (isCurrentSale()) root.querySelector<HTMLElement>('.trade-shop .trade-submit')?.focus({preventScroll:true})
    })
    restore.observe(root,{childList:true})
  }

  function refresh() {
    const batch = [...lines.values()]
    const result = usesReserved(rows) ? {ok:false,reason:'material-reserved'} as const :
      batch.length ? previewSale(inventory, batch, factor) : null
    const reason = !result || result.ok ? '' : result.reason === 'material-reserved' ? '製作材料已保留，請調整賣單或取消追蹤' :
      rejectMessages[result.reason] +
      (result.reason === 'price-changed' || result.reason === 'item-not-found' ? '，請清空後重選' : '')
    const count = [...lines.keys()].reduce((sum,key) => sum + counted(key),0)
    const chosen = rows.filter(row => lines.has(row.key))
    submit.setAttribute('aria-label','賣出'+(chosen.length === 1 ? enhancedName(chosen[0].item) : '所選道具'))
    submit.disabled = !result?.ok
    totals.replaceChildren(el('span',{},'已選 '+lines.size+' 種／'+count+' 件'),
      el('strong',{},'賣得 '+(result ? result.ok ? result.gold : '—' : 0)+' 金幣'))
    summary.replaceChildren(el('span',{},'金幣 '+gold+' → '+(result?.ok ? gold+result.gold : gold)),
      el('span',{},'負重 '+weight+' → '+(result?.ok ? result.weight : weight)))
    status.textContent = [notice,reason].filter(Boolean).join('。') ||
      (lines.size ? '再點一次背包裡的道具可移出賣單' : '點背包裡的道具加入賣單')
    status.classList.toggle('trade-warning',!!reason)
  }

  function drawRow(row: Row, line: SaleLine) {
    const {item, key, available} = row
    const label = enhancedName(item)
    const total = el('span',{class:'sale-price'})
    const field = el('input',{type:'number',min:'1',max:String(available),value:String(line.quantity),
      'aria-label':label+' 數量'})
    const less = button('−','減少數量',()=>change(counted(key)-1))
    const more = button('+','增加數量',()=>change(counted(key)+1))
    const all = button('全','選取全部數量',()=>change(available))
    const remove = button('移出','移出'+label,()=>put(key,undefined,'sell'))
    const controls = [less,field,more,all,remove]
    controls.forEach((control,i) => { control.dataset.control = key+'-'+i })
    function sync() {
      const n = lines.get(key)?.quantity ?? NaN
      const valid = Number.isSafeInteger(n) && n > 0 && n <= available
      less.disabled = !(n > 1)
      more.disabled = n >= available
      all.disabled = !available || n === available
      total.textContent = available ? line.unitPrice + ' × ' + (valid ? n : '—') + ' = ' + (valid ? n*line.unitPrice : '—') + ' 金幣'
        : '製作材料已保留'
    }
    function change(n:number, typing = false) {
      if (!field.isConnected || !isCurrentSale()) return
      lines.set(key,{...line,quantity:typing ? n : Math.max(1,Math.min(available,n))})
      notice = ''
      if (!typing) field.value = String(lines.get(key)!.quantity)
      sync()
      refresh()
    }
    const read = () => change(/^\d+$/.test(field.value) ? Number(field.value) : NaN, true)
    field.oninput = event => {
      if (event instanceof InputEvent && event.isComposing) change(NaN, true)
      else read()
    }
    field.addEventListener('compositionend', read)
    field.onwheel = event => { if (document.activeElement === field) event.preventDefault() }
    sync()
    return el('div',{class:'sale-row',role:'group','aria-label':label+' 賣出數量','data-testid':'sale-line'},
      artIcon(itemIcon(item.id)),
      el('span',{class:'sale-info'},el('span',{class:'sale-label rarity-'+item.rarity},label),total),
      el('div',{class:'sale-stepper'},...controls))
  }

  for (const row of rows) {
    const line = lines.get(row.key)
    if (line) list.append(drawRow(row,line))
  }
  if (!lines.size) list.append(el('div',{class:'trade-empty'},rows.length ? '點右側背包裡的道具，放進這張賣單' : '背包是空的'))
  refresh()
  return {tools, foot, desk}
}
