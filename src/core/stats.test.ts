import { describe, expect, it } from 'vitest'
import { nextThreshold } from './character'
import { testClasses } from './test-support'

const warden = testClasses['warden']!

describe('nextThreshold：屬性距下一個有加成的門檻', () => {
  it('回傳最近的門檻與那一格開始變動的衍生數值', () => {
    expect(nextThreshold('str', 8, warden)).toEqual({ at: 10, stats: ['carryCapacity'] })
    expect(nextThreshold('str', 13, warden)).toEqual({ at: 14, stats: ['meleeDamage', 'meleeHit', 'carryCapacity'] })
    expect(nextThreshold('int', 8, warden)).toEqual({ at: 12, stats: ['magicDamage'] })
  })

  it('體質與精神的門檻也算 HP／MP 每級成長的階段', () => {
    expect(nextThreshold('con', 12, warden)).toEqual({ at: 14, stats: ['hpMax'] })
    expect(nextThreshold('spi', 13, warden)).toEqual({ at: 14, stats: ['mpMax'] })
  })

  it('剛好站在門檻上時看下一個門檻', () => {
    expect(nextThreshold('con', 14, warden)).toEqual({ at: 15, stats: ['defense'] })
  })

  it('硬上限前沒有再變動的門檻就回傳 null', () => {
    expect(nextThreshold('str', 34, warden)).toBeNull()
    expect(nextThreshold('str', 35, warden)).toBeNull()
  })
})
