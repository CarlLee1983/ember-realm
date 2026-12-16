import { describe, expect, it } from 'vitest'
import { companionKinds, companionRules, companionSlotRules } from '../data/companions'
import { monsterArt } from '../data/art'
import { classes } from '../data/classes'
import { skills } from '../data/skills'
import { parseMap } from './map'
import { cast, createCompanionGame } from './test-companions'
import { collectUntil, monsterKind, noGear, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const arena = (spawns: Parameters<typeof parseMap>[2] = []) => parseMap([row(14), row(14), row(14)], { x: 0, y: 1 }, spawns)
const bare = { gold: 0, pack: [], ...noGear }

describe('召喚術', () => {
  it('一次召喚多隻：佔滿名額後整筆生效，每隻都有自己的編號', () => {
    const game = createCompanionGame(arena(), { character: { level: 10 } }, bare)
    const mp = game.snapshot().character?.mp ?? 0

    expect(cast(game, 'legion')).toEqual({ ok: true })

    expect(game.snapshot().companions.map(companion => companion.id)).toEqual([1, 2, 3])
    expect(game.snapshot().companionSlots).toEqual({ used: 3, total: 3 })
    expect(game.snapshot().character?.mp).toBe(mp - 5)
  })

  it('名額不夠整筆拒絕：不會只召出其中幾隻，MP 與冷卻都不動', () => {
    const game = createCompanionGame(arena())
    const before = game.snapshot().character?.mp

    expect(cast(game, 'legion')).toEqual({ ok: false, reason: 'companion-slots-full' })

    expect(game.snapshot().companions).toEqual([])
    expect(game.snapshot().character?.mp).toBe(before)
    expect(game.drainEvents().filter(event => event.type === 'skill-used')).toEqual([])
  })

  it('同一個技能重複施放只刷新時限：不加隻數、不佔額外名額，也不回 HP', () => {
    const game = createCompanionGame(arena())
    cast(game, 'conjure')
    game.advance(40_000)
    expect(game.snapshot().companions[0]?.remainingMs).toBe(20_000)

    expect(cast(game, 'conjure')).toEqual({ ok: true })

    expect(game.snapshot().companions).toHaveLength(1)
    expect(game.snapshot().companions[0]).toMatchObject({ remainingMs: 60_000, hp: 40 })
    expect(game.snapshot().companionSlots.used).toBe(1)
  })

  it('名額滿了也能刷新：已經在場的召喚不被「再佔一次名額」擋下', () => {
    const game = createCompanionGame(arena())
    cast(game, 'titan')

    expect(game.snapshot().companionSlots).toEqual({ used: 2, total: 2 })
    expect(cast(game, 'titan')).toEqual({ ok: true })
  })

  it('沉默擋召喚（召喚是法術）：被拒 silenced，MP 不扣、不召出', () => {
    const game = createCompanionGame(arena())
    cast(game, 'gag')
    const mp = game.snapshot().character?.mp

    expect(cast(game, 'conjure', 1)).toEqual({ ok: false, reason: 'silenced' })

    expect(game.snapshot().companions).toEqual([])
    expect(game.snapshot().character?.mp).toBe(mp)
  })

  it('強度隨施放者等級：1 級護衛 HP 40、攻擊 13（打 2 防禦的怪造成 11）；10 級 HP 58、攻擊 22（造成 20）', () => {
    const damageOf = (level: number) => {
      const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
      const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 6, y: 1 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5), character: { level } }, bare)
      cast(game, 'conjure')
      const maxHp = game.snapshot().companions[0]?.maxHp
      game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
      const hit = collectUntil(game, found => found.some(event => event.type === 'attack')).find(event => event.type === 'attack')
      return { maxHp, damage: hit?.type === 'attack' ? hit.damage : null }
    }

    expect(damageOf(1)).toEqual({ maxHp: 40, damage: 11 })
    expect(damageOf(10)).toEqual({ maxHp: 58, damage: 20 })
  })
})

describe('玩家死亡', () => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 12, attack: 1000, attackIntervalMs: 1000 })
  const dying = (skillId: string, level = 1) => {
    const game = createCompanionGame(arena([{ kind: 'wolf', at: { x: 12, y: 1 } }]), { monsterKinds: { wolf }, random: scriptedRandom(0.5), character: { level, exp: 0 } }, bare)
    cast(game, skillId)
    game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'hold' } })
    game.drainEvents()
    return { game, events: collectUntil(game, found => found.some(event => event.type === 'player-died')) }
  }

  it('召喚物全部解散（原因 owner-died），名額釋出', () => {
    const { game, events } = dying('legion', 10)

    expect(events.some(event => event.type === 'player-died')).toBe(true)
    expect(events.filter(event => event.type === 'companion-dismissed').map(event => (event.type === 'companion-dismissed' ? [event.companionId, event.reason] : null))).toEqual([[1, 'owner-died'], [2, 'owner-died'], [3, 'owner-died']])
    expect(game.snapshot().companions).toEqual([])
    expect(game.snapshot().companionSlots.used).toBe(0)
  })

  it('傭兵（玩家死亡時保留）留下，跟著玩家回到出生點', () => {
    const { game, events } = dying('mercenary')

    expect(events.some(event => event.type === 'player-died')).toBe(true)
    expect(events.some(event => event.type === 'companion-dismissed')).toBe(false)
    expect(game.snapshot().companions.map(companion => companion.kind)).toEqual(['hireling'])
    expect(game.snapshot().companions[0]).toMatchObject({ pending: false })
    expect(game.snapshot().player).toMatchObject({ x: 0, y: 1 })
  })
})

describe('正式資料', () => {
  it('每個召喚技能引用的種類都存在，用的美術是既有的怪物圖', () => {
    const summons = Object.entries(skills).flatMap(([id, skill]) => (skill.effect.kind === 'summon' ? [{ id, kind: skill.effect.companionKind }] : []))

    for (const { kind } of summons) expect(companionKinds[kind]).toBeDefined()
    for (const [id, kind] of Object.entries(companionKinds)) expect(Object.keys(monsterArt), id).toContain(kind.art)
  })

  it('名額表與規則：段起點嚴格遞增、名額不遞減、硬上限 8，焰語者另有加成', () => {
    const { table, hardCap } = companionSlotRules

    expect(table.map(step => [step.fromLevel, step.slots])).toEqual([[1, 1], [15, 2], [30, 3], [45, 4], [70, 5]])
    expect(hardCap).toBe(8)
    expect(companionRules.regenPercent).toBe(5)
    expect(classes.flamespeaker?.companionSlotBonus).toBe(3)
  })
})
