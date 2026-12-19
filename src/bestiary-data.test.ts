import { expect, it } from 'vitest'
import { monsterKinds } from './data/monsters'
import { monsters, searchEntries } from './bestiary-data'

it('織網蛛的防卷特產列在前面，圖鑑不會調動實際掉寶順序', () => {
  const loot = monsterKinds['web-spinner'].loot!.entries
  const order = loot.map(e => e.itemId)
  const spider = monsters().find(e => e.id === 'web-spinner')!
  const hint = spider.lines.find(([label]) => label === '特產')?.[1]
  expect(hint).toContain('防卷')
  expect(hint).toContain('1 倍掉率')
  expect(hint).toContain('防具強化卷軸 7.5%')
  expect(hint).toContain('熾燃防具卷軸 1.5%')
  expect(spider.drops!.slice(0, 2).map(d => d.id)).toEqual(['armor-enhance-scroll', 'blaze-armor-scroll'])
  expect(loot.map(e => e.itemId)).toEqual(order)
})

it('搜尋武券會找到武卷特產，完整品名優先列出特產並保留種類與地區篩選', () => {
  const entries = monsters()
  const adder = entries.find(e => e.id === 'fork-adder')!
  expect(searchEntries(entries, ' 武券 ')).toContain(adder)
  expect(searchEntries(entries, '防券').map(e => e.id)).toContain('web-spinner')
  expect(searchEntries(entries, '防券')).toEqual(searchEntries(entries, '防卷'))
  const other = entries.find(e => e.drops?.some(d => d.id === 'weapon-enhance-scroll') &&
    !e.lines.some(([label]) => label === '特產') && e.zone !== adder.zone && e.group !== adder.group)!
  const pair = [other, adder]
  expect(searchEntries(pair, '武器強化卷軸')).toEqual([adder, other])
  expect(searchEntries(pair, '武器強化卷軸', other.group)).toEqual([other])
  expect(searchEntries(pair, '武器強化卷軸', '', adder.zone)).toEqual([adder])
  expect(searchEntries(pair, '')).toEqual(pair)
})
