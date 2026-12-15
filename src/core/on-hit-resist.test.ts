import { describe, expect, it } from 'vitest'
import { skills as realSkills } from '../data/skills'
import type { Game } from './game'
import { parseMap } from './map'
import { collect, createGameWithCharacter, createGameWithInventory, monsterKind, scriptedRandom, testSkills, wearing } from './test-support'

/** 命中附帶的狀態（技能、彈藥、被動）和狀態技能走同一條成功率公式：基礎機率扣魔法抗性減免與該狀態的抗性，夾在 5% 到 95%。 */
const one = parseMap(['.....'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
const dummyWith = (overrides: Parameters<typeof monsterKind>[0] = {}) => monsterKind({ maxHp: 500, attackIntervalMs: 60_000, ...overrides })
const quake = realSkills['hearth-quake']!
const statuses = (game: Game) => game.snapshot().monsters.flatMap(monster => monster.statuses.map(status => status.kind))

/** 用正式的爐震資料對一隻怪物出手；亂數依序是命中、傷害浮動、暈眩判定。 */
function quakeAt(statusDraw: number, kind = dummyWith(), skill = quake): Game {
  const game = createGameWithCharacter(one, { monsterKinds: { dummy: kind }, random: scriptedRandom(0.5, 0.5, statusDraw), skills: { ...testSkills, 'hearth-quake': skill }, learned: ['hearth-quake'] })
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'hearth-quake' } })
  expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
  return game
}

describe('爐震的暈眩走狀態成功率公式', () => {
  it('沒有抗性：基礎 80%，亂數 0.79 暈、0.81 不暈', () => {
    expect(statuses(quakeAt(0.79))).toEqual(['stun'])
    expect(statuses(quakeAt(0.81))).toEqual([])
  })

  it('魔法抗性 12（減免 36）加暈眩抗性 10：80 − 36 − 10 = 34%', () => {
    const resistant = dummyWith({ magicResist: 12, statusResist: { stun: 10 } })

    expect(statuses(quakeAt(0.33, resistant))).toEqual(['stun'])
    expect(statuses(quakeAt(0.35, resistant))).toEqual([])
  })

  it('抗性高到成功率變負：夾在下限 5%', () => {
    const tank = dummyWith({ magicResist: 20, statusResist: { stun: 30 } })

    expect(statuses(quakeAt(0.04, tank))).toEqual(['stun'])
    expect(statuses(quakeAt(0.06, tank))).toEqual([])
  })

  it('基礎機率 100% 的重擊也夾在上限 95%', () => {
    const sure = { ...quake, effect: { ...quake.effect, onHit: { status: 'stun' as const, chance: 1, durationMs: 1500 } } }

    expect(statuses(quakeAt(0.94, dummyWith(), sure))).toEqual(['stun'])
    expect(statuses(quakeAt(0.96, dummyWith(), sure))).toEqual([])
  })

  it('免疫的怪物不吃、也不取機率亂數（下一個亂數留給之後的出手）', () => {
    let draws = 0
    const next = scriptedRandom(0.5)
    const game = createGameWithCharacter(one, { monsterKinds: { dummy: dummyWith({ statusImmune: ['stun'] }) }, random: () => (draws += 1, next()), skills: { ...testSkills, 'hearth-quake': quake }, learned: ['hearth-quake'] })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'hearth-quake' } })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(draws).toBe(2)
    expect(statuses(game)).toEqual([])
  })

  it('重複被控保護：暈眩結束後三秒內，同一隻怪物再被擊中也不會再暈（機率照取）', () => {
    const rearmed = { ...quake, cooldownMs: 0 }
    const game = quakeAt(0.1, dummyWith(), rearmed)
    game.drainEvents()
    game.advance(1600)
    expect(statuses(game)).toEqual([])

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.drainEvents().some(event => event.type === 'status-applied')).toBe(false)
    expect(statuses(game)).toEqual([])
  })
})

describe('彈藥與被動的命中附帶狀態也吃魔法抗性', () => {
  const bow = (draws: readonly number[], kind = dummyWith({ magicResist: 10 })) =>
    createGameWithInventory(one, { gold: 0, pack: [], ...wearing({ weapon: 'bow' }, { itemId: 'fineArrow', quantity: 10 }) }, { monsterKinds: { dummy: kind }, random: scriptedRandom(...draws) })

  it('精製箭的減速（25%）遇到魔法抗性 10（減免 30）：成功率落到下限 5%', () => {
    const lands = bow([0.5, 0.5, 0.04])
    const misses = bow([0.5, 0.5, 0.06])
    for (const game of [lands, misses]) {
      game.dispatch({ type: 'attack', monsterId: 1 })
      collect(game, 1200)
    }

    expect(statuses(lands)).toEqual(['slow'])
    expect(statuses(misses)).toEqual([])
  })

  it('附毒被動（50%）遇到魔法抗性 10：50 − 30 = 20%', () => {
    const poisoned = (draw: number) => {
      const game = createGameWithCharacter(one, { monsterKinds: { dummy: dummyWith({ magicResist: 10 }) }, random: scriptedRandom(0.5, 0.5, draw), learned: ['venomous'] })
      game.dispatch({ type: 'attack', monsterId: 1 })
      collect(game, 1200)
      return statuses(game)
    }

    expect(poisoned(0.19)).toEqual(['dot'])
    expect(poisoned(0.21)).toEqual([])
  })
})
