import { button, el } from './dom'

export interface SaleFilter {
  query: string
  category: string
}

/** Keep the search field (and its IME composition) mounted while filtering the list. */
export function saleFilter(state: SaleFilter, changed: () => void) {
  const search = el('input', {type:'search', placeholder:'搜尋背包', 'aria-label':'搜尋背包', 'data-control':'sale-search'})
  const category = el('select', {'aria-label':'賣出分類', 'data-control':'sale-category'},
    ...['全部','可售','雜物'].map(name => el('option', {value:name}, name)))
  search.value = state.query
  category.value = state.category
  const empty = el('div',{class:'trade-empty'},'沒有符合的道具')
  const entries = new Map<string, {
    choice: HTMLButtonElement
    label: string
    sellable: boolean
    junk: boolean
    show: (visible:boolean) => void
  }>()
  const visible = new Set<string>()
  function apply() {
    visible.clear()
    const query = state.query.trim().toLowerCase()
    for (const [key,entry] of entries) {
      const match = entry.label.toLowerCase().includes(query) &&
        (state.category === '全部' || (state.category === '可售' ? entry.sellable : entry.junk))
      entry.show(match)
      if (match) visible.add(key)
    }
    empty.hidden = !entries.size || !!visible.size
  }
  function update() {
    if (!search.isConnected) return
    state.query = search.value
    state.category = category.value
    apply()
    changed()
  }
  search.oninput = category.onchange = update
  function reset() {
    search.value = ''
    category.value = '全部'
    update()
  }
  let firstHidden: HTMLButtonElement | undefined
  const reveal = button('', '', () => {
    const target = firstHidden
    reset()
    target?.focus()
  })
  function hiddenCount(chosen: readonly {key:string}[]) {
    const hidden = chosen.filter(row => !visible.has(row.key))
    firstHidden = hidden.length ? entries.get(hidden[0].key)?.choice : undefined
    const count = hidden.length
    reveal.textContent = '顯示另 ' + count + ' 種'
    reveal.setAttribute('aria-label','顯示隱藏的 ' + count + ' 種已選道具')
    return count ? [reveal] : []
  }
  return {search,category,empty,entries,visible,apply,reset,hiddenCount}
}
