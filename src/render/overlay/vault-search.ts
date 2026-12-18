import { enhancedName, type ItemInfo } from '../../core/items'
import { kindLabels } from '../item-labels'
import { el } from './dom'

export const tradeKey = ({item}: {item: ItemInfo}) => item.id + ':' + item.enhancement

/** 同一強化值的裝備可一起存取，格數仍按件計。各類依首次出現排序。 */
export function vaultRows(entries: readonly {item: ItemInfo; quantity: number}[], category: string, query: string) {
  const groups = new Map<string, Map<string, {item: ItemInfo; quantity: number; price: number}>>()
  const text = query.trim().toLowerCase()
  for (const entry of entries) {
    const { item, quantity } = entry
    const kind = kindLabels[item.kind]
    if (category === '可存入' ? item.bound || item.quest : category !== '全部' && kind !== category) continue
    if (!enhancedName(item).toLowerCase().includes(text)) continue
    let group = groups.get(kind)
    if (!group) groups.set(kind, group = new Map())
    const key = tradeKey(entry)
    const row = group.get(key)
    if (row) row.quantity += quantity
    else group.set(key, {item, quantity, price: 0})
  }
  return Array.from(groups.values()).flatMap(group => Array.from(group.values()))
}

export function vaultSearch(deposit: boolean, category: string, query: string,
  update: (category: string, text: string, caret: number | null) => void) {
  const search = el('input', { type:'search', 'aria-label':'搜尋道具', placeholder:'搜尋道具或強化等級', value:query, 'data-control':'search' })
  const filter = el('select', { 'aria-label':'道具分類', 'data-control':'category' })
  for (const kind of ['全部', ...(deposit ? ['可存入'] : []), ...Object.values(kindLabels)]) {
    filter.append(el('option', {value:kind}, kind))
  }
  filter.value = category
  filter.onchange = () => update(filter.value, search.value, null)
  const commit = () => update(filter.value, search.value, search.selectionStart ?? search.value.length)
  search.oninput = event => { if (!(event instanceof InputEvent && event.isComposing)) commit() }
  search.addEventListener('compositionend', commit)
  return el('div', {class:'vault-search'}, search, filter)
}
