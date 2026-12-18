import { afterEach, expect, it, vi } from 'vitest'
import { classes } from '../../data/classes'
import { createStatList, statChanges } from './stat-preview'

afterEach(() => { vi.unstubAllGlobals() })

it('守爐衛綠水、勇氣與喪鐘騎士疊至攻速 235 時顯示實際速度，其他數值照原值', () => {
  const cells = new Map<string, { textContent: string }>()
  vi.stubGlobal('document', {
    createElement: () => ({
      textContent: '',
      setAttribute(name: string, value: string) {
        if (name === 'data-testid') cells.set(value, this)
      },
      append() {},
    }),
  })
  const list = createStatList('')
  const stats = { ...classes.warden.base, attackSpeed: 235, moveSpeed: 30, hpMax: 350, defense: -2 }
  list.update(stats)
  const read = (key: string) => cells.get('stat-' + key)?.textContent
  expect([read('attackSpeed'), read('moveSpeed'), read('hpMax'), read('defense')]).toEqual(['200', '50', '350', '-2'])
  list.update({ ...stats, attackSpeed: 40, moveSpeed: 220 })
  expect([read('attackSpeed'), read('moveSpeed')]).toEqual(['50', '200'])
})

it('背包只列換裝後實際改變的數值，越過上下限只算有效差距', () => {
  const current = { ...classes.warden.base, attackSpeed: 235, moveSpeed: 30 }
  expect(statChanges(current, { ...current, attackSpeed: 210, moveSpeed: 45 })).toEqual([])
  expect(statChanges(current, { ...current, attackSpeed: 190, moveSpeed: 112 })).toEqual([
    { key: 'attackSpeed', before: 200, after: 190, diff: -10 },
    { key: 'moveSpeed', before: 50, after: 112, diff: 62 },
  ])
})
