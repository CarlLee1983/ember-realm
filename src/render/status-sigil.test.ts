import { expect, it } from 'vitest'
import { items } from '../data/items'
import { skills } from '../data/skills'
import { harmfulStatuses } from '../data/status'
import { statusChips } from './status-chips'
import { statusSigil } from './status-sigil'

it('增益道具、技能（含破隱和號令）與非形態狀態都有專屬圖與色碼', () => {
  const buffIds: string[] = []
  for (const [id, item] of Object.entries(items)) {
    if (item.kind === 'consumable' && item.use?.kind === 'buff') buffIds.push(`item:${id}`)
  }
  for (const [id, { effect }] of Object.entries(skills)) {
    if (effect.kind === 'buff' || (effect.kind === 'stealth' && effect.onBreak) || (effect.kind === 'rally' && effect.buff)) buffIds.push(id)
  }
  const icons = buffIds.map(skillId => statusChips([], [{ skillId, name: skillId, remainingMs: 1000 }], null).chips[0].icon)
  for (const id of [...harmfulStatuses, 'shield', 'stealth', 'combo']) icons.push({ kind: 'status', id })
  expect(icons).toHaveLength(48)
  for (const icon of icons) {
    expect(statusSigil(icon), icon.id).toEqual({ src: `sigils/${icon.id}.png`, color: expect.stringMatching(/^#[0-9a-f]{6}$/) })
  }
})

it('形態、分類錯誤、未知名稱與原型屬性都交由原圖示處理', () => {
  expect(statusSigil({ kind: 'form', id: 'shield' })).toBeNull()
  expect(statusSigil({ kind: 'item', id: 'swift-wind' })).toBeNull()
  expect(statusSigil({ kind: 'skill', id: 'green-potion' })).toBeNull()
  for (const id of ['unknown', '../shield', 'shield?', '__proto__', 'constructor', 'toString']) {
    expect(statusSigil({ kind: 'status', id }), id).toBeNull()
  }
})
