import { searchEntries } from '../bestiary-data'
import { categories, type Category, type RecordCard, type Reference } from './types'

export interface Filters {
  q?: string
  group?: string
  zone?: string
  rarity?: string
}

export function filterBook(records: RecordCard[], filters: Filters): RecordCard[] {
  const { group, zone, rarity } = filters
  const q = filters.q?.trim().toLowerCase() ?? ''
  const pool = rarity ? records.filter(record => record.rarity === rarity) : records
  // searchEntries returns the original objects in specialty-first order.
  const matches = searchEntries(pool, q, group, zone) as RecordCard[]
  const rank = ({ name }: RecordCard) => name === q ? 0 : name.includes(q) ? 1 : 2
  return q ? matches.sort((a, b) => rank(a) - rank(b)) : matches
}

export function bookHash(scope?: Category, filters: Filters = {}, selected?: Reference) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  if (selected && !scope) params.set('all', '1')
  const category = selected?.category ?? scope
  return '#book' + (category ? '/' + category : '') + (selected ? '/' + encodeURIComponent(selected.id) : '')
    + (params.size ? '?' + params : '')
}

export function parseBook(hash: string, records: RecordCard[]) {
  const [path, ...query] = hash.split('?')
  const [, key, id, extra] = path.split('/')
  const params = new URLSearchParams(query.join('?'))
  const category = Object.hasOwn(categories, key) ? key as Category : undefined
  const scope = id && params.get('all') === '1' ? undefined : category
  const pool = scope ? records.filter(record => record.category === scope) : records
  const selected = records.find(record => record.category === category && encodeURIComponent(record.id) === id)
  let invalid = Boolean((key && !category) || (id && !selected) || extra !== undefined)
  const filters: Filters = { q: params.get('q') ?? '' }
  for (const field of ['group', 'zone', 'rarity'] as const) {
    const value = params.get(field)
    if (!value) continue
    if (scope && pool.some(record => record[field] === value)) filters[field] = value
    else invalid = true
  }
  if (selected && !filterBook([selected], filters).length) invalid = true
  return { scope, pool, filters, invalid, selected: invalid ? undefined : selected }
}
