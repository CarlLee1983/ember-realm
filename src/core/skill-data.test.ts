import { describe, expect, it } from 'vitest'
import type { OrdinaryMonsterKind } from '../data/monsters'
import type { SkillDef } from '../data/skills'
import { parseMap } from './map'
import { createTestGame, monsterKind, testSkills } from './test-support'

const map = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 3, y: 0 } }])
const base: SkillDef = { name: '測試', description: '測試', mpCost: 1, cooldownMs: 0, effect: { kind: 'heal', amount: 10 } }

const withSkill = (skill: SkillDef) => () => createTestGame(map, { monsterKinds: { wolf: monsterKind() }, skills: { ...testSkills, bad: skill } })
const withMonster = (kind: Partial<OrdinaryMonsterKind>) => () => createTestGame(map, { monsterKinds: { wolf: monsterKind(kind) } })

describe('開局的技能資料檢查：不合就丟例外', () => {
  it('正常的測試資料可以開局', () => {
    expect(withSkill(base)).not.toThrow()
  })

  it('魔法威力、回復量、位移距離、隱身時間要是正數', () => {
    expect(withSkill({ ...base, effect: { kind: 'magic-damage', power: 0 } })).toThrow('魔法傷害的威力')
    expect(withSkill({ ...base, effect: { kind: 'heal', amount: 0 } })).toThrow('回復量')
    expect(withSkill({ ...base, effect: { kind: 'dash', distance: 1.5 } })).toThrow('位移的距離')
    expect(withSkill({ ...base, effect: { kind: 'stealth', durationMs: 0 } })).toThrow('隱身的持續時間')
  })

  it('友方技能只能是治療、增益、護盾；號令的增益時間與狀態的最大層數要是正整數', () => {
    expect(withSkill({ ...base, beneficiary: 'ally', effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } })).toThrow('友方技能只能是')
    expect(withSkill({ ...base, beneficiary: 'ally' })).not.toThrow()
    expect(withSkill({ ...base, effect: { kind: 'rally', buff: { kind: 'buff', durationMs: 0 } } })).toThrow('號令的增益持續時間')
    expect(withSkill({ ...base, effect: { kind: 'status', status: 'slow', target: 'enemy', durationMs: 1000, strength: 10, successPercent: 100, maxStacks: 0 } })).toThrow('最大層數')
    expect(withSkill({ ...base, effect: { kind: 'status', status: 'slow', target: 'enemy', durationMs: 1000, strength: 10, successPercent: 100, maxStacks: 3 } })).not.toThrow()
  })

  it('耗 HP、耗血傷害係數、施法時間、條件加成、技能階的數字要合理', () => {
    expect(withSkill({ ...base, hpCost: { amount: 0 } })).toThrow('耗 HP')
    expect(withSkill({ ...base, hpCost: { maxHpPercent: 120 } })).toThrow('耗 HP')
    expect(withSkill({ ...base, hpDamageRatio: 2 })).toThrow('耗血傷害係數')
    expect(withSkill({ ...base, castMs: 0 })).toThrow('施法動作時間')
    expect(withSkill({ ...base, statusBonus: { status: 'stealth', multiplier: 0 } })).toThrow('條件加成')
    expect(withSkill({ ...base, tier: 0 })).toThrow('技能階')
  })

  it('被動技能不耗資源、條件與機率要合理、不能要求不存在的武器類型', () => {
    const passive = (fields: Extract<SkillDef['effect'], { kind: 'passive' }>, mpCost = 0): SkillDef => ({ ...base, mpCost, effect: fields })

    expect(withSkill(passive({ kind: 'passive' }, 3))).toThrow('被動技能不耗')
    expect(withSkill(passive({ kind: 'passive', when: { hpBelow: 0 } }))).toThrow('HP 比例')
    expect(withSkill(passive({ kind: 'passive', when: { weaponTypes: ['spear'] } }))).toThrow('未知的武器類型')
    expect(withSkill(passive({ kind: 'passive', doubleDamageChance: 0 }))).toThrow('雙倍傷害機率')
    expect(withSkill(passive({ kind: 'passive', onHit: { status: 'slow', chance: 0.5, durationMs: 1000 } }))).toThrow('減速的強度')
  })
})

describe('開局的技能資料檢查：連擊、標記、連打與引爆', () => {
  const strike = { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } as const
  const brand = { status: 'brand', strength: 5, durationMs: 8000, maxStacks: 5 } as const

  it('連打下數、連擊加層與要求層數、條件加成的每層加成與形態指定要合理', () => {
    expect(withSkill({ ...base, effect: { ...strike, hits: 3, marks: [brand], detonate: { status: 'brand', perStackMultiplier: 0.4 } } })).not.toThrow()
    expect(withSkill({ ...base, effect: { ...strike, hits: 0 } })).toThrow('連打下數')
    expect(withSkill({ ...base, comboGain: 0, effect: strike })).toThrow('連擊加層')
    expect(withSkill({ ...base, requiresCombo: 1.5, effect: strike })).toThrow('要求的連擊層數')
    expect(withSkill({ ...base, statusBonus: { status: 'combo', multiplier: 1, perStack: 0 }, effect: strike })).toThrow('每層加成')
    expect(withSkill({ ...base, statusBonus: { status: 'stealth', multiplier: 2, formId: 'x' }, effect: strike })).toThrow('只有形態狀態')
  })

  it('標記的持續時間、層數與上限要是正整數、強度不能是負的；引爆每層的倍數要大於 0', () => {
    expect(withSkill({ ...base, effect: { ...strike, marks: [{ ...brand, durationMs: 0 }] } })).toThrow('標記的持續時間')
    expect(withSkill({ ...base, effect: { ...strike, marks: [{ ...brand, stacks: 0 }] } })).toThrow('標記的層數')
    expect(withSkill({ ...base, effect: { ...strike, marks: [{ ...brand, strength: -1 }] } })).toThrow('標記的強度')
    expect(withSkill({ ...base, effect: { ...strike, detonate: { status: 'brand', perStackMultiplier: 0 } } })).toThrow('引爆每層')
  })

  it('連舞的窗口與上限要是正整數', () => {
    const passive = { ...base, mpCost: 0, cooldownMs: 0 }
    expect(withSkill({ ...passive, effect: { kind: 'passive', comboWindowMs: 2000, comboMaxStacks: 1 } })).not.toThrow()
    expect(withSkill({ ...passive, effect: { kind: 'passive', comboWindowMs: 0 } })).toThrow('連擊窗口')
    expect(withSkill({ ...passive, effect: { kind: 'passive', comboMaxStacks: 0 } })).toThrow('連擊層數上限')
  })
})

describe('開局的怪物資料檢查：遠程與法術', () => {
  const spell = (skill: Partial<SkillDef>, chance = 1, cooldownMs = 1000) => ({ skill: { ...base, effect: { kind: 'magic-damage' as const, power: 10 }, range: 5, ...skill }, chance, cooldownMs })

  it('合格的遠程怪與施法怪可以開局', () => {
    expect(withMonster({ range: 4, spells: [spell({})] })).not.toThrow()
  })

  it('射程、法術的種類、射程、機率、冷卻都要合理', () => {
    expect(withMonster({ range: 0 })).toThrow('怪物的射程')
    expect(withMonster({ spells: [spell({ effect: { kind: 'heal', amount: 5 } })] })).toThrow('只能是物理重擊（不帶附帶狀態與連射）、魔法傷害或對敵人的狀態')
    expect(withMonster({ spells: [spell({ range: undefined })] })).toThrow('要給射程')
    expect(withMonster({ spells: [spell({}, 0)] })).toThrow('機率')
    expect(withMonster({ spells: [spell({}, 1, -1)] })).toThrow('冷卻')
  })

  it('範圍技能：物理重擊可以當怪物法術（不能帶附帶狀態與連射）；自身圓可以省略射程，其他形狀要給', () => {
    const strike = { kind: 'strike' as const, damageMultiplier: 1.5, hitBonus: 0 }
    const stomp = { effect: strike, shape: { kind: 'self-circle' as const, radius: 2, maxTargets: 3 }, range: undefined }

    expect(withMonster({ spells: [spell(stomp)] })).not.toThrow()
    expect(withMonster({ spells: [spell({ ...stomp, castMs: 1500 })] })).not.toThrow()
    expect(withMonster({ spells: [spell({ ...stomp, effect: { ...strike, onHit: { status: 'stun', chance: 1, durationMs: 1000 } } })] })).toThrow('只能是物理重擊')
    expect(withMonster({ spells: [spell({ ...stomp, effect: { ...strike, shots: 3 } })] })).toThrow('只能是物理重擊')
    expect(withMonster({ spells: [spell({ ...stomp, shape: { kind: 'target-circle', radius: 2, maxTargets: 3 } })] })).toThrow('要給射程')
    expect(withMonster({ spells: [spell({ ...stomp, shape: { kind: 'self-circle', radius: 0, maxTargets: 3 } })] })).toThrow('半徑')
  })

  it('怪物法術的狀態欄位也走同一套檢查：成功率超過 100 被擋', () => {
    const stun = { kind: 'status' as const, status: 'stun' as const, target: 'enemy' as const, durationMs: 1000, successPercent: 150 }

    expect(withMonster({ spells: [spell({ effect: stun })] })).toThrow('成功率')
  })
})

describe('開局的技能資料檢查：持續回復與名額被動', () => {
  const buff = { kind: 'buff', durationMs: 5000 } as const
  const passive = { ...base, mpCost: 0, cooldownMs: 0 }

  it('增益的持續回復要在 0 到 100 之間（不含 0），號令附帶的增益也一樣', () => {
    expect(withSkill({ ...base, effect: { ...buff, regenPercent: 2 } })).not.toThrow()
    expect(withSkill({ ...base, effect: { ...buff, regenPercent: 0 } })).toThrow('持續回復')
    expect(withSkill({ ...base, effect: { ...buff, regenPercent: 120 } })).toThrow('持續回復')
    expect(withSkill({ ...base, effect: { kind: 'rally', buff: { ...buff, regenPercent: -1 } } })).toThrow('持續回復')
  })

  it('被動給的名額要是正整數、不帶條件', () => {
    expect(withSkill({ ...passive, effect: { kind: 'passive', companionSlots: 1 } })).not.toThrow()
    expect(withSkill({ ...passive, effect: { kind: 'passive', companionSlots: 0 } })).toThrow('被動給的名額')
    expect(withSkill({ ...passive, effect: { kind: 'passive', companionSlots: 1, when: { hpBelow: 0.5 } } })).toThrow('被動給的名額')
  })
})
