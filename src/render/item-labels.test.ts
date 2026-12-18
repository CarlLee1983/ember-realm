import { expect, it } from 'vitest'
import { loadBand } from '../core/encumbrance'
import { carryReadout, loadSummary } from './item-labels'

it.each([
  [45, '正常', 55, '超過 45% 停止自然回復'],
  [45.1, '偏重', 54.9, '停止自然回復'],
  [80, '偏重', 20, '停止自然回復'],
  [80.1, '超重', 19.9, '不能攻擊與施法'],
  [100, '滿載', 0, '無法撿取'],
  [105, '滿載', 0, '無法撿取'],
] as const)('負重 %s / 100，顯示剩餘容量與限制', (weight, label, remaining, effect) => {
  const result = carryReadout({weight, capacity: 100, load: loadBand(weight, 100)})
  expect(result).toMatchObject({ label, remaining, percent: weight + '%' })
  expect(result.effect).toContain(effect)
})

it('未滿載時不會把百分比進位成 100%', () => {
  const result = carryReadout({ weight: 219.9, capacity: 220, load: 'overloaded' })
  expect(result.percent).toBe('99.95%')
  expect(result.remaining).toBe(0.1)
})

it.each([
  [297.99, 'normal', '49.998%', '達 50% 停止自然回復'],
  [298, 'heavy', '50%', '停止自然回復'],
  [494.67, 'heavy', '82.998%', '停止自然回復'],
  [494.68, 'overloaded', '83%', '不能攻擊'],
  [595.99, 'overloaded', '99.998%', '不能攻擊'],
  [596, 'full', '100%', '無法撿取'],
] as const)('試玩重量 %s 不因顯示進位而跨越負重階段', (weight, load, percent, effect) => {
  const readout = carryReadout({weight, capacity: 596, load, expeditionCarry: true})
  expect(readout.percent).toBe(percent)
  expect(readout.effect).toContain(effect)
  if (percent.includes('.')) expect(loadSummary(weight, 596)).toContain(percent)
})
