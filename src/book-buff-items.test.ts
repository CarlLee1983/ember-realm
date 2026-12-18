import { expect, it } from 'vitest'
import { statusDemo } from './book-status-demo'
import { inventory } from './book-items'
import { itemDemo } from './book-item-demo'

it('圖鑑列明兩種加速組別、疊加上限及勇氣藥水的本職，示範實際效果', () => {
  const book = inventory()
  const green = book.find(row => row.id === 'green-potion')!
  const courage = book.find(row => row.id === 'courage-potion')!
  expect(green.lines.flat().join(' ')).toMatch(/攻速 \+25%、移速 \+25%.*300 秒.*加速組.*2 倍/)
  expect(courage.lines.flat().join(' ')).toMatch(/職業加速組.*守爐衛/)
  expect(itemDemo(courage).captions.join(' ')).toMatch(/勇氣藥水.*攻速 \+25%、移速 \+25%/)
  expect(itemDemo(courage).assets).toContain('illustrations/items/courage-potion')
})


it('新增增益法術示範寫出加成與實際受益者', () => {
  const ability = {id:'life-bloom',name:'回春術',group:'',subtitle:'',lines:[]}
  expect(statusDemo({...ability,folder:'buffs'}).assets.join(' ')).not.toContain('companions/')
  expect(statusDemo({...ability,folder:'buffs'}).captions[2]).toContain('每秒回復最大 HP 的 1%')
})

it('歸途戒指圖鑑說明使用條件、往返方式與爐火鎮售價', () => {
  const entry = inventory().find(row => row.id === 'hearth-ring')!
  const text = entry.lines.flat().join(' ')
  expect(text).toMatch(/全職業.*滿載.*免費.*R.*回城記點.*返回獵場/)
  expect(text).toMatch(/爐火鎮.*商人.*120/)
})

it('生鏽短劍圖鑑列出守爐衛起始配備和商店，不再列怪物掉落', () => {
  const { lines } = inventory().find(row => row.id === 'rusty-sword')!
  expect(lines).toContainEqual(['初始', '守爐衛'])
  expect(lines).toContainEqual(['購買', expect.stringMatching(/爐火鎮.*商人.*45/)])
  expect(lines.map(([label]) => label)).not.toContain('掉落')
})
