import { describe, expect, it } from 'vitest'
import { companionSlotRules } from '../data/companions'
import { deathRules } from '../data/death'
import { collectUntil, monsterKind, noGear, scriptedRandom } from './test-support'
import { companionSlotTotal } from './companion-slots'
import { parseMap } from './map'
import { cast, createCompanionGame, testCompanionKinds } from './test-companions'
import { testClasses } from './test-support'

const row = (length: number) => '.'.repeat(length)
const field = parseMap(['.'.repeat(10), '.'.repeat(10)], { x: 0, y: 0 })
const withBonus = (bonus: number) => ({ ...testClasses, warden: { ...testClasses.warden, companionSlotBonus: bonus } })

describe('名額總額：等級、職業加成與硬上限', () => {
  it('正式名額表：1／15／30／45／70 級各是 1／2／3／4／5 格，級與級之間維持前一格', () => {
    const totals = [1, 14, 15, 29, 30, 44, 45, 69, 70, 99].map(level => companionSlotTotal(companionSlotRules, level))

    expect(totals).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
  })

  it('加成相加後夾在硬上限 8 以內', () => {
    expect(companionSlotTotal(companionSlotRules, 70, 3)).toBe(8)
    expect(companionSlotTotal(companionSlotRules, 70, 6)).toBe(8)
    expect(companionSlotTotal(companionSlotRules, 1, 3)).toBe(4)
  })

  it('快照回報已用與總額：測試名額表 1 級 2 格；職業加成併入，硬上限 6', () => {
    const level = (bonus = 0) => createCompanionGame(field, { classes: withBonus(bonus) }).snapshot().companionSlots

    expect(level()).toEqual({ used: 0, total: 2 })
    expect(level(3)).toEqual({ used: 0, total: 5 })
    expect(level(10)).toEqual({ used: 0, total: 6 })
  })

  it('正式資料：焰語者的職業加成是 3 格', async () => {
    const { classes } = await import('../data/classes')

    expect(classes.flamespeaker?.companionSlotBonus).toBe(3)
    expect(classes.warden?.companionSlotBonus).toBeUndefined()
  })
})

describe('名額在生成時才檢查', () => {
  it('等級掉下去：已經在場的同伴不被移除，但名額超額，召喚新的被拒', () => {
    const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 12, attack: 1000, attackIntervalMs: 1000 })
    const map = parseMap([row(14), row(14), row(14)], { x: 0, y: 1 }, [{ kind: 'wolf', at: { x: 12, y: 1 } }])
    const game = createCompanionGame(map, { monsterKinds: { wolf }, random: scriptedRandom(0.5), deathRules: { ...deathRules, exemptLevel: 1 }, character: { level: 10, exp: 0 } }, { gold: 0, pack: [], ...noGear })
    expect(cast(game, 'warband')).toEqual({ ok: true })
    expect(game.snapshot().companionSlots).toEqual({ used: 3, total: 3 })
    game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'hold' } })

    collectUntil(game, found => found.some(event => event.type === 'player-died'))

    expect(game.snapshot().character?.level).toBe(9)
    expect(game.snapshot().companions).toHaveLength(3)
    expect(game.snapshot().companionSlots).toEqual({ used: 3, total: 2 })
    expect(cast(game, 'conjure', 1)).toEqual({ ok: false, reason: 'companion-slots-full' })
  })

  it('召喚物與傭兵共用同一池：壯衛佔 2 格用完 1 級的 2 格，再召護衛被拒、MP 不扣', () => {
    const game = createCompanionGame(field)
    expect(cast(game, 'titan')).toEqual({ ok: true })
    expect(game.snapshot().companionSlots).toEqual({ used: 2, total: 2 })
    const mp = game.snapshot().character?.mp

    expect(cast(game, 'conjure', 1)).toEqual({ ok: false, reason: 'companion-slots-full' })

    expect(game.snapshot().character?.mp).toBe(mp)
    expect(game.snapshot().companions.map(companion => companion.kind)).toEqual(['brute'])
  })

  it('壯衛的 slots 來自種類資料（2），護衛是 1', () => {
    expect([testCompanionKinds.brute?.slots, testCompanionKinds.guard?.slots]).toEqual([2, 1])
  })
})
