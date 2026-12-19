import { expect, it } from 'vitest'
import { bladeContact } from './melee-fx'

it('橫向斬擊錫翅金龜時，點擊容差不會把接觸點推到甲殼外', () => {
  const target = { x: 0, y: 0 }
  for (const x of [-64, 64]) {
    expect(bladeContact({ x, y: 0 }, target, 13)).toEqual(target)
  }
})

it('熔鐵巨像的手臂移開時，橫向接觸只修正透明的一側', () => {
  const target = { x: 0, y: 0 }
  // HD 第 2 格，軀幹高度 48，左右各偏移 26 的像素分別為實色及透明。
  const correct = ({ x }: { x: number }) => x === 26 ? { x: -2, y: 1 } : undefined
  expect(bladeContact({ x: 64, y: 0 }, target, 45, false, correct)).toEqual({ x: 24, y: 1 })
  expect(bladeContact({ x: -64, y: 0 }, target, 45, false, correct)).toEqual({ x: -26, y: 0 })
})

it('橫向打大型怪時接觸點落在劍端與怪物接觸的位置，兩側都能命中',()=>{
  const actor={x:128,y:50}
  expect(bladeContact(actor,{x:64,y:50},45)).toEqual({x:90,y:50})
  expect(bladeContact(actor,{x:192,y:50},45)).toEqual({x:166,y:50})
  expect(bladeContact(actor,{x:64,y:50},14).x).toBeLessThanOrEqual(78)
})

it('斜前方貼身斬及遠方地裂保持原來命中位置',()=>{
  const actor={x:128,y:100}
  for(const to of [{x:96,y:116},{x:128,y:68},{x:128,y:100},{x:0,y:100}]){
    expect(bladeContact(actor,to,35)).toEqual(to)
  }
})

it('起手後退到射程外，單體斬擊的接觸點仍落在劍端，範圍技則留在遠方目標', () => {
  const from = { x: 128, y: 100 }, to = { x: 0, y: 100 }
  expect(bladeContact(from, to, 14, true)).toEqual({ x: 90, y: 100 })
  expect(bladeContact(from, to, 14, false)).toEqual(to)
})
