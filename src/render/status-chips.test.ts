import { describe, expect, it } from 'vitest'
import type { FormSnapshot } from '../core/form-snapshot'
import type { BuffSnapshot } from '../core/skills'
import type { StatusKind, StatusSnapshot } from '../core/status'
import { forms } from '../data/forms'
import { countdown, maxChips, statusChips } from './status-chips'

const status = (kind: StatusKind, remainingMs: number, extra: Partial<StatusSnapshot> = {}): StatusSnapshot => ({ kind, strength: 0, stacks: 1, remainingMs, ...extra })
const form = (remainingMs: number): FormSnapshot => ({ id: 'ember-claw', name: '燼爪形', tier: 1, art: 'ash-wolf', modifiers: forms['ember-claw']!.modifiers, weaponClasses: ['melee'], skillRule: 'block', replacementSkillIds: [], remainingMs })
const buff = (skillId: string, name: string, remainingMs: number): BuffSnapshot => ({ skillId, name, remainingMs })

describe('倒數文字', () => {
  it('毫秒進位成秒、到期前至少 1 秒；一分鐘以上寫成「分:秒」', () => {
    expect([0, 1, 999, 1000, 1001, 59_000, 59_001, 60_000, 540_000, 600_000].map(ms => countdown(ms).time)).toEqual(['1', '1', '1', '1', '2', '59', '1:00', '1:00', '9:00', '10:00'])
    expect(countdown(1001).seconds).toBe(2)
  })
})

describe('狀態圖示列的排序與分組', () => {
  it('依序：形態、控場與負面（紅框組）、增益（護盾、隱身、連擊、技能增益；綠框組），與核心快照的順序無關', () => {
    const { chips, hidden } = statusChips(
      [status('shield', 12_000, { strength: 40 }), status('stun', 2000), status('form', 540_000), status('slow', 4000, { strength: 30 }), status('combo', 3000, { stacks: 3, strength: 9 })],
      [buff('ash-ward', '灰燼護體', 20_000)],
      form(540_000),
    )

    expect(hidden).toBe(0)
    expect(chips.map(chip => [chip.group, chip.key, chip.name, chip.time])).toEqual([
      ['form', 'form', '燼爪形', '9:00'],
      ['negative', 'stun', '暈眩', '2'],
      ['negative', 'slow', '減速', '4'],
      ['positive', 'shield', '護盾', '12'],
      ['positive', 'combo', '連擊', '3'],
      ['positive', 'buff:ash-ward', '灰燼護體', '20'],
    ])
  })

  it('形態用借來的怪物外觀、狀態用暫代的單字、技能增益用技能圖示', () => {
    const { chips } = statusChips([status('form', 60_000), status('stun', 1000)], [buff('ash-ward', '灰燼護體', 5000)], form(60_000))

    expect(chips.map(chip => chip.icon)).toEqual([{ kind: 'monster', id: 'ash-wolf' }, { kind: 'glyph', text: '暈' }, { kind: 'skill', id: 'ash-ward' }])
  })

  it('連擊與烙痕一律帶層數，其他狀態疊到兩層以上才帶；說明寫層數與護盾吸收量', () => {
    const { chips } = statusChips([status('combo', 3000, { stacks: 1 }), status('brand', 3000, { stacks: 4 }), status('slow', 3000, { stacks: 2 }), status('stun', 3000), status('shield', 3000, { strength: 55 })], [], null)

    expect(Object.fromEntries(chips.map(chip => [chip.key, chip.stacks]))).toEqual({ stun: null, slow: 2, brand: 4, shield: null, combo: 1 })
    expect(chips.find(chip => chip.key === 'brand')?.hint).toBe('烙痕（4 層）：每層讓目標受到的傷害增加')
    expect(chips.find(chip => chip.key === 'shield')?.hint).toBe('護盾（吸收量 55）：吸收傷害，吸收完就消失')
  })

  it('超過 12 枚就收成「+N」：形態與負面優先留著，被收掉的是排在最後的增益', () => {
    const buffs = Array.from({ length: 12 }, (_, index) => buff(`skill-${index}`, `增益${index}`, 10_000))
    const { chips, hidden } = statusChips([status('form', 60_000), status('stun', 1000)], buffs, form(60_000))

    expect(maxChips).toBe(12)
    expect(chips).toHaveLength(12)
    expect(chips.slice(0, 2).map(chip => chip.key)).toEqual(['form', 'stun'])
    expect(hidden).toBe(2)
  })

  it('沒有狀態與增益就是空的', () => {
    expect(statusChips([], [], null)).toEqual({ chips: [], hidden: 0 })
  })
})
