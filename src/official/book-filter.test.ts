import { expect, it } from 'vitest'
import { filterBook, parseBook, bookHash } from './book-filter'
import type { RecordCard } from './types'

const spider: RecordCard = {
  id: 'web-spinner', category: 'monsters', name: '織網蛛', group: '主動', zone: '荒原',
  subtitle: '', lines: [['特產', '防卷 · 防具強化卷軸']], links: [], image: '',
}
const scroll: RecordCard = {
  id: 'armor-enhance-scroll', category: 'items', name: '防具強化卷軸', group: '卷軸',
  subtitle: '防具 & +#', lines: [], links: [], image: '', rarity: '優良',
}
const records = [spider, scroll]

it('優先列出品名，保留特產別名與複合篩選', () => {
  expect(filterBook(records, { q: '防具強化' })).toEqual([scroll, spider])
  expect(filterBook(records, { q: ' 防券 ', zone: '荒原', group: '主動' })).toEqual([spider])
  expect(filterBook(records, { group: '首領' })).toEqual([])
  expect(filterBook(records, { rarity: '優良' })).toEqual([scroll])
})

it('全站查詢點入條目仍能還原搜尋範圍與特殊字元', () => {
  const hash = bookHash(undefined, { q: '防具 & +#' }, scroll)
  expect(parseBook(hash, records)).toMatchObject({ scope: undefined, filters: { q: '防具 & +#' }, selected: scroll })
  expect(parseBook('#book/monsters/web-spinner?zone=荒原', records).selected).toBe(spider)
})

it('失效連結顯示提示，不把其他條目當作指定結果', () => {
  for (const hash of ['#book/constructor', '#book/monsters/%E', '#book/items/deleted', '#book/monsters/web-spinner?q=熾燃', '#book/items?rarity=過期']) {
    expect(parseBook(hash, records)).toMatchObject({ invalid: true, selected: undefined })
  }
})
