import { enhancedName, type ItemInfo } from '../../core/items'
import { kindLabels } from '../item-labels'
import { el } from './dom'

export const tradeKey = ({item}: {item: ItemInfo}) => item.id + ':' + item.enhancement

/** 同一強化值的裝備可一起存取，格數仍按件計。各類依首次出現排序。 */
export function vaultRows(entries: readonly {item: ItemInfo; quantity: number}[], category: string, query: string) {
  const groups = new Map<string, Map<string, {item: ItemInfo; quantity: number}>>()
  const text = query.trim().toLowerCase()
  for (const entry of entries) {
    const { item, quantity } = entry
    const kind = kindLabels[item.kind]
    if (category !== '全部' && kind !== category) continue
    if (!enhancedName(item).toLowerCase().includes(text)) continue
    let group = groups.get(kind)
    if (!group) groups.set(kind, group = new Map())
    const key = tradeKey(entry)
    const row = group.get(key)
    if (row) row.quantity += quantity
    else group.set(key, {item, quantity})
  }
  return Array.from(groups.values()).flatMap(group => Array.from(group.values()))
}

export function vaultSearch(update: (category: string, text: string) => void) {
  const search = el('input', { type: 'search', 'aria-label': '搜尋道具', placeholder: '搜尋道具或強化等級' })
  const filter = el('select', { 'aria-label': '倉庫道具分類' }, el('option', { value: '全部' }, '全部種類'),
    ...Object.values(kindLabels).map(kind => el('option', { value: kind }, kind)))
  const commit = () => update(filter.value, search.value)
  filter.onchange = commit
  search.oninput = event => { if (!(event instanceof InputEvent && event.isComposing)) commit() }
  search.addEventListener('compositionend', commit)
  return el('div', { class: 'vault-search' }, search, filter)
}
