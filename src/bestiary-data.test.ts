import { expect, it } from 'vitest'
import { monsterKinds } from './data/monsters'
import { allies, monsters, residents, searchEntries } from './bestiary-data'
import { spawnOf } from './core/test-places'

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

it('在圖鑑查到引燈港傭兵的招募地點、港口傳送費與老引燈人的委託', () => {
  for (const id of ['merc-port-pike', 'merc-port-arbalist']) {
    expect(allies().find(entry => entry.id === id)?.lines).toContainEqual(['據點', '引燈港 · 招募官'])
  }
  const npcs = residents()
  expect(npcs.find(entry => entry.id === 'port-teleporter')?.lines).toContainEqual(['傳送至此', '到訪後可從其他據點傳送至此，需 3000 金幣。'])
  expect(npcs.find(entry => entry.id === 'port-lamplighter')?.lines).toContainEqual(['委託', expect.stringContaining('50')])
})

it('寄殼王的圖鑑顯示重生間隔', () => {
  expect(monsters().find(entry => entry.id === 'shell-king')?.lines).toContainEqual(['重生', '擊敗後 16 分鐘'])
})

it('居民圖鑑能以任務物品反查老引燈人，並保留灰冠堡的委託', () => {
  const npcs = residents()
  expect(searchEntries(npcs, '舊燈鏡').map(entry => entry.id)).toEqual(['port-lamplighter'])
  expect(searchEntries(npcs, '熄燈殘芯').map(entry => entry.id)).toEqual(['keep-marshal'])
  const giver = npcs.find(entry => entry.id === 'port-lamplighter')!
  expect(giver.lines).toContainEqual(['65 級', '收集舊燈鏡 × 8'])
})

it('按地城獵場或起始座標找一般怪，跨樓層的種類分開列出數量', () => {
  const entries = monsters()
  const north = searchEntries(entries, '地城北廳')
  expect(north.map(e => e.id).sort()).toEqual(['bow-skeleton', 'rust-skeleton', 'shield-skeleton'])
  for (const [id, count] of [['rust-skeleton', 9], ['shield-skeleton', 3], ['bow-skeleton', 2]] as const) {
    expect(north.find(e => e.id === id)?.lines).toContainEqual(['獵場', expect.stringContaining('地城北廳 ' + count + ' 隻')])
  }
  const [ogre] = searchEntries(entries, '往後段的大廳')
  expect(ogre.id).toBe('kiln-ogre')
  expect(ogre.lines).toContainEqual(['獵場', expect.stringContaining('沉鐘墓廊 16 隻')])
  const at = spawnOf('crypt', 'kiln-ogre')
  expect(searchEntries(entries, '(' + at.x + ', ' + at.y + ')')).toContain(ogre)
  const guard = entries.find(e => e.id === 'chain-warden')!
  expect(guard.lines.filter(([label]) => label === '獵場').map(([,text]) => text)).toEqual([
    expect.stringContaining('沉鐘墓廊 14 隻'), expect.stringContaining('封印地庫 11 隻'),
  ])
  const boss = entries.find(e => e.id === 'forge-colossus')!
  expect(boss.lines.filter(([label]) => label === '獵場').map(([,text]) => text)).toEqual([
    expect.stringContaining('封印地庫 1 隻'),
  ])
})
