import { describe, expect, it } from 'vitest'
import type { FormSnapshot } from '../core/form-snapshot'
import type { BuffSnapshot } from '../core/skills'
import type { StatusKind, StatusSnapshot } from '../core/status'
import { forms } from '../data/forms'
import { countdown, maxChips, statusChips, statusTooltip } from './status-chips'

const status = (kind: StatusKind, remainingMs: number, extra: Partial<StatusSnapshot> = {}): StatusSnapshot => ({ kind, strength: 0, stacks: 1, remainingMs, ...extra })
const form = (remainingMs: number): FormSnapshot => ({ id: 'ember-claw', name: '燼爪形', tier: 1, art: 'ash-wolf', modifiers: forms['ember-claw']!.modifiers, weaponClasses: ['melee'], skillRule: 'block', replacementSkillIds: [], remainingMs })
const buff = (skillId: string, name: string, remainingMs: number): BuffSnapshot => ({ skillId, name, remainingMs })

describe('倒數文字', () => {
  it('只在剩下最後 10 秒時提示到期，刷新時間後解除提示', () => {
    const flags = [10_001, 10_000, 1, 300_000].map(ms => {
      const { chips } = statusChips([status('combo', ms)], [buff('item:green-potion', '綠色藥水', ms)], null)
      return chips.map(chip => chip.expiring)
    })
    expect(flags).toEqual([[false, false], [true, true], [true, true], [false, false]])
  })

  it('毫秒進位成秒、到期前至少 1 秒；一分鐘以上寫成「分:秒」', () => {
    expect([0, 1, 999, 1000, 1001, 59_000, 59_001, 60_000, 540_000, 600_000].map(ms => countdown(ms).time)).toEqual(['1', '1', '1', '1', '2', '59', '1:00', '1:00', '9:00', '10:00'])
    expect(countdown(1001).seconds).toBe(2)
  })
})

describe('狀態圖示列的排序與分組', () => {
  it('依序：形態、控場與負面、增益（護盾、隱身、連擊、技能增益），與核心快照的順序無關', () => {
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

  it('形態與狀態使用各自的專屬圖片、技能增益用技能圖示', () => {
    const { chips } = statusChips([status('form', 60_000), status('stun', 1000)], [buff('ash-ward', '灰燼護體', 5000)], form(60_000))

    expect(chips.map(chip => chip.icon)).toEqual([{ kind: 'form', id: 'ember-claw' }, { kind: 'status', id: 'stun' }, { kind: 'skill', id: 'ash-ward' }])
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

it('藥水各自顯示物品圖、效果與時間，技能保留技能圖與詳細說明', () => {
  const { chips } = statusChips([], [
    buff('item:green-potion', '綠色藥水', 296000),
    buff('item:courage-potion', '勇氣藥水', 300000),
    buff('ash-ward', '灰燼護體', 15500),
  ], null)
  expect(chips.map(c => [c.icon.kind, c.icon.id, c.time])).toEqual([
    ['item','green-potion','4:56'], ['item','courage-potion','5:00'], ['skill','ash-ward','16'],
  ])
  expect(chips[0].hint).toContain('攻速 +25%')
  expect(chips[1].hint).toContain('移速 +25%')
  expect(chips[2].hint).toContain('防禦增加 6')
})

it('燈系法術只列玩家獲得的近戰傷害、命中、減免或回復，不列範圍和人數', () => {
  const { chips } = statusChips([], [buff('lamp-valor', '燈戰意', 15000), buff('all-lamps', '眾燈齊明', 20000)], null)
  expect(chips.map(chip => chip.hint)).toEqual([
    '燈戰意：近戰傷害 +10%、近戰命中 +8、遠程命中 +8',
    '眾燈齊明：近戰傷害 +20%、傷害減免 +15%、每秒回復最大 HP 的 2%',
  ])
})

it('煙遁破隱後只顯示觸發的攻速，速度用百分比，其他屬性仍是點數', () => {
  const { chips } = statusChips([], [
    buff('smoke-veil', '煙遁', 4300),
    buff('ash-stride', '燼步', 8000),
    buff('ember-surge', '燼血激發', 8000),
    buff('blade-frenzy', '刃舞狂熱', 8000),
    buff('swift-wind', '疾行術', 8000),
  ], null)
  expect(chips.map(chip => chip.hint)).toEqual([
    '煙遁：破隱後攻速 +30%',
    '燼步：移速 +25%、攻速 +15%',
    '燼血激發：迴避 +3、移速 +20%、力量 +3、敏捷 +3',
    '刃舞狂熱：攻速 +20%、迴避 +10',
    '疾行術：攻速 +25%、移速 +25% · 加速組，後用取代前者。任一加速組生效即跑步，兩組共用跑步基速',
  ])
})

it('提示首行顯示名稱和剩餘時間，內容保留職業與互斥規則，不重複原始時長', () => {
  const { chips } = statusChips([status('shield', 9500, { strength: 55 })], [
    buff('item:green-potion', '綠色藥水', 299000),
    buff('item:courage-potion', '勇氣藥水', 9000),
    buff('giant-strength', '巨力術', 61000),
  ], null)
  expect(chips.map(statusTooltip)).toEqual([
    { heading: '護盾（吸收量 55）', remaining: '剩 10 秒', effect: '吸收傷害，吸收完就消失', note: '' },
    { heading: '綠色藥水', remaining: '剩 4:59', effect: '攻速 +25%、移速 +25%', note: '全職業 · 加速組，後用取代前者。任一加速組生效即跑步，兩組共用跑步基速' },
    { heading: '勇氣藥水', remaining: '剩 9 秒', effect: '攻速 +25%、移速 +25%', note: '限守爐衛 · 職業加速組，後用取代前者。任一加速組生效即跑步，兩組共用跑步基速' },
    { heading: '巨力術', remaining: '剩 1:01', effect: '力量 +3', note: '與巨力藥劑只保留最後一次效果，時間重算' },
  ])
  expect(chips[1].hint).toContain('300 秒')
})
