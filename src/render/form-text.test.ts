import { describe, expect, it } from 'vitest'
import { forms } from '../data/forms'
import { describeForm, describeModifiers } from './form-text'

describe('形態說明文字', () => {
  it('修正依固定順序列出，百分比與速度寫 %，其餘是固定值；沒有修正寫「沒有修正」', () => {
    expect(describeModifiers({ attackPercent: 10, attackSpeed: 15 })).toBe('攻擊 +10%、攻速 +15%')
    expect(describeModifiers({ dodge: 5, defense: 4, hpMax: 40, moveSpeed: 20 })).toBe('移速 +20%、防禦 +4、最大 HP +40、迴避 +5')
    expect(describeForm({ tier: 1, modifiers: {}, weaponClasses: ['ranged'], skillRule: { kind: 'block' } }).modifiers).toBe('沒有修正')
  })

  it('正式形態：階數、可用武器與技能集規則；覺醒形態寫「覺醒」與保留', () => {
    expect(describeForm(forms['ash-moth']!)).toEqual({ tier: '階 1', modifiers: '攻擊 +18%、攻速 +15%、移速 +40%、防禦 +4、最大 HP +40、命中 +5、迴避 +5', weapons: '可用武器：近戰、遠程', rule: '變身期間封鎖職業技能（藥水與卷軸照常）' })
    expect(describeForm(forms['ember-dance']!)).toMatchObject({ tier: '覺醒', weapons: '可用武器：近戰', rule: '保留職業技能' })
  })
})
