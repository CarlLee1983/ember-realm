import { expect, it } from 'vitest'
import type { PackEntrySnapshot } from '../../core/inventory'
import { itemInfo } from '../../core/items'
import { items } from '../../data/items'
import { saleRows } from './trade-selection'

const helm = (enhancement: number): PackEntrySnapshot => ({
  item: {id: 'helm', name:'鐵頂盔', enhancement, kind:'armor', rarity:'common', price:120, weight:4, bonuses:{}},
  quantity:1, learn:null, remainingMs:null, statsIfEquipped:null,
})

it('相同強化階合併為一列，背包重排不會改變選取鍵', () => {
  const rows = saleRows([helm(1), helm(0), helm(1)])
  expect(rows.map(row => row.quantity)).toEqual([2,1])
  expect(rows[0].key).toEqual(saleRows([helm(0),helm(1)])[1].key)
  expect(rows[0].key).not.toEqual(rows[1].key)
})

it('追蹤蛾翼短刃時，合併後只留一份配方所需材料，取消即解除', () => {
  const stack = (id:string, quantity:number): PackEntrySnapshot => ({
    ...helm(0), item:itemInfo(items,id)!, quantity,
  })
  const pack = [stack('ash-shell',2), stack('moth-dust',1), stack('ash-shell',3)]
  expect(saleRows(pack,'veil-fang')).toMatchObject([
    {quantity:5, reserved:3, available:2}, {quantity:1, reserved:1, available:0},
  ])
  expect(saleRows(pack,undefined)).toMatchObject([
    {quantity:5, reserved:0, available:5}, {quantity:1, reserved:0, available:1},
  ])
})
