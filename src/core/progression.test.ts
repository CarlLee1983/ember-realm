import { describe, expect, it } from 'vitest'
import { experienceCurve } from '../data/character'
import { parseMap } from './map'
import { collectUntil, createGameWithCharacter, monsterKind, scriptedRandom } from './test-support'
import type { Game } from './game'
import type { GameEvent } from './events'

const [toLevel2, toLevel3] = experienceCurve
const line = (...xs: number[]) => parseMap(['..........'], { x: 0, y: 0 }, xs.map(x => ({ kind: 'dummy', at: { x, y: 0 } })))
const killed = (events: readonly GameEvent[]) => events.some(event => event.type === 'killed')

function fight(exp: number, ...monsterXs: number[]) {
  return fightWith({ exp, attack: 20, attackIntervalMs: 500 }, ...monsterXs)
}

function fightWith(overrides: Parameters<typeof monsterKind>[0], ...monsterXs: number[]) {
  return createGameWithCharacter(line(...monsterXs), { monsterKinds: { dummy: monsterKind(overrides) }, random: scriptedRandom(0.5, 0.5) })
}

function killNext(game: Game, monsterId: number) {
  game.dispatch({ type: 'attack', monsterId })
  return collectUntil(game, killed)
}

describe('擊殺與經驗', () => {
  it('打到怪物 HP 歸零：4 次命中（13 + 13 + 13 + 13 ≥ 40）後依序發出 killed 與 exp-gained', () => {
    const game = fightWith({ attackIntervalMs: 100_000 }, 1)

    const events = killNext(game, 1)

    const hit = { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 13 }
    expect(events).toEqual([hit, hit, hit, hit, { type: 'killed', monsterId: 1 }, { type: 'exp-gained', amount: 10 }])
  })

  it('擊殺後得到經驗，快照的怪物清單移除該怪，之後再攻擊它被拒', () => {
    const game = fight(10, 1)

    killNext(game, 1)

    expect(game.snapshot().character).toMatchObject({ level: 1, exp: 10 })
    expect(game.snapshot().monsters).toEqual([])
    expect(game.snapshot().player.target).toBeNull()
    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: false, reason: 'monster-not-found' })
  })

  it('升級：發出 level-up，屬性點 +1，HP/MP 上限依公式提升並補滿', () => {
    const game = fight(toLevel2 + 5, 1)

    const events = killNext(game, 1)

    expect(events.filter(event => event.type !== 'attack')).toEqual([
      { type: 'killed', monsterId: 1 },
      { type: 'exp-gained', amount: toLevel2 + 5 },
      { type: 'level-up', newLevel: 2, pointsGained: 1 },
      { type: 'save-due' },
    ])
    expect(events.some(event => event.type === 'attack' && event.target.kind === 'player' && event.hit)).toBe(true)
    expect(game.snapshot().character).toMatchObject({
      level: 2,
      exp: 5,
      unspentPoints: 1,
      hp: 120,
      mp: 37,
      derived: { hpMax: 120, mpMax: 37, attack: 16, hit: 22 },
    })
  })

  it('一次擊殺可連升多級', () => {
    const game = fight(toLevel2 + toLevel3 + 1, 1)

    const events = killNext(game, 1)

    expect(events.filter(event => event.type === 'level-up')).toEqual([
      { type: 'level-up', newLevel: 2, pointsGained: 1 },
      { type: 'level-up', newLevel: 3, pointsGained: 1 },
    ])
    expect(game.snapshot().character).toMatchObject({ level: 3, exp: 1, unspentPoints: 2 })
  })

  it('15 級上限：到達時只發一次 level-cap-reached，之後經驗不再累積也不再發事件', () => {
    const game = fight(1_000_000, 1, 2)

    const first = killNext(game, 1)

    expect(first.filter(event => event.type === 'level-up').map(event => event.type === 'level-up' && event.newLevel)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    expect(first.find(event => event.type === 'exp-gained')).toEqual({ type: 'exp-gained', amount: experienceCurve.reduce((total, needed) => total + needed, 0) })
    expect(first.filter(event => event.type === 'level-cap-reached')).toEqual([{ type: 'level-cap-reached' }])
    expect(game.snapshot().character).toMatchObject({ level: 15, exp: 0, unspentPoints: 14 })

    const second = killNext(game, 2)

    expect(second.filter(event => event.type !== 'attack')).toEqual([{ type: 'killed', monsterId: 2 }])
    expect(game.snapshot().character).toMatchObject({ level: 15, exp: 0, unspentPoints: 14 })
  })
})

describe('分配屬性點（ticket 02 遺留的正向路徑）', () => {
  it('升級取得 1 點後分配：屬性與衍生數值改變，可用點數減少，且不能再多分', () => {
    const game = fight(toLevel2, 1)
    killNext(game, 1)
    expect(game.snapshot().character).toMatchObject({ unspentPoints: 1, attributes: { str: 14 }, derived: { attack: 16 } })

    expect(game.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ unspentPoints: 0, attributes: { str: 15, dex: 10, con: 12, int: 8 }, derived: { attack: 17 } })
    expect(game.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: false, reason: 'insufficient-points' })
  })
})
