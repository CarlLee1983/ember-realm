import { describe, expect, it } from 'vitest'
import { experienceCurve } from './experience'
import { parseMap } from './map'
import type { SaveData } from './save'
import { collectUntil, createGameWithCharacter, createGameWithInventory, monsterKind, scriptedRandom, noGear } from './test-support'
import type { Game } from './game'
import type { GameEvent } from './events'

const [toLevel2, toLevel3] = experienceCurve
const emptyInventory = { gold: 0, pack: [], ...noGear }
/** 從等級 from 升到等級 to 所需的經驗總和。 */
const expBetween = (from: number, to: number) => experienceCurve.slice(from - 1, to - 1).reduce((total, needed) => total + needed, 0)
const line = (...xs: number[]) => parseMap(['..........'], { x: 0, y: 0 }, xs.map(x => ({ kind: 'dummy', at: { x, y: 0 } })))
const killed = (events: readonly GameEvent[]) => events.some(event => event.type === 'killed')

function fight(exp: number, ...monsterXs: number[]) {
  return fightWith({ exp, attack: 20, attackIntervalMs: 500 }, ...monsterXs)
}

function fightWith(overrides: Parameters<typeof monsterKind>[0], ...monsterXs: number[]) {
  return createGameWithCharacter(line(...monsterXs), { monsterKinds: { dummy: monsterKind(overrides) }, random: scriptedRandom(0.5, 0.5) })
}

/** 從指定的角色狀態（等級、最高等級、經驗、點數等）起打倒一隻給 exp 經驗的怪物。 */
function fightFrom(character: Partial<SaveData['character']>, exp: number) {
  return createGameWithInventory(line(1), emptyInventory, {
    character,
    monsterKinds: { dummy: monsterKind({ exp, attack: 20, attackIntervalMs: 500 }) },
    random: scriptedRandom(0.5, 0.5),
  })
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

  it('升級：發出 level-up，30 級以前沒有屬性點，HP/MP 上限依公式提升並補滿', () => {
    const game = fight(toLevel2 + 5, 1)

    const events = killNext(game, 1)

    expect(events.filter(event => event.type !== 'attack')).toEqual([
      { type: 'killed', monsterId: 1 },
      { type: 'exp-gained', amount: toLevel2 + 5 },
      { type: 'level-up', newLevel: 2, pointsGained: 0 },
      { type: 'save-due' },
    ])
    expect(events.some(event => event.type === 'attack' && event.target.kind === 'player' && event.hit)).toBe(true)
    expect(game.snapshot().character).toMatchObject({
      level: 2,
      exp: 5,
      unspentPoints: 0,
      hp: 120,
      mp: 37,
      derived: { hpMax: 120, mpMax: 37, meleeDamage: 15, meleeHit: 22 },
    })
  })

  it('一次擊殺可連升多級', () => {
    const game = fight(toLevel2 + toLevel3 + 1, 1)

    const events = killNext(game, 1)

    expect(events.filter(event => event.type === 'level-up')).toEqual([
      { type: 'level-up', newLevel: 2, pointsGained: 0 },
      { type: 'level-up', newLevel: 3, pointsGained: 0 },
    ])
    expect(game.snapshot().character).toMatchObject({ level: 3, exp: 1, unspentPoints: 0 })
  })

  it('99 級上限：到達時只發一次 level-cap-reached，之後經驗不再累積也不再發事件', () => {
    const game = fight(12_000_000_000, 1, 2)

    const first = killNext(game, 1)

    expect(first.filter(event => event.type === 'level-up').map(event => event.type === 'level-up' && event.newLevel)).toEqual(Array.from({ length: 98 }, (_, index) => index + 2))
    expect(first.find(event => event.type === 'exp-gained')).toEqual({ type: 'exp-gained', amount: expBetween(1, 99) })
    expect(first.filter(event => event.type === 'level-cap-reached')).toEqual([{ type: 'level-cap-reached' }])
    expect(game.snapshot().character).toMatchObject({ level: 99, exp: 0, unspentPoints: 70 })

    const second = killNext(game, 2)

    expect(second.filter(event => event.type !== 'attack')).toEqual([{ type: 'killed', monsterId: 2 }])
    expect(game.snapshot().character).toMatchObject({ level: 99, exp: 0, unspentPoints: 70 })
  })

  it('經驗曲線：1 到 2 級需要 1,500，前段每級約 1.25 倍，後段約 1.05 倍，50 級起將原需求乘四，共 98 段', () => {
    expect(experienceCurve.slice(0, 4)).toEqual([1500, 1875, 2344, 2930])
    expect(experienceCurve[38]).toBe(7_222_237)
    expect(experienceCurve[39]).toBe(9_027_797)
    expect(experienceCurve[40]).toBe(9_479_186)
    expect(experienceCurve).toHaveLength(98)
    expect(expBetween(1, 50)).toBe(149_655_841)
    expect(experienceCurve.slice(48, 51)).toEqual([14_005_076, 58_821_316, 61_762_384])
    expect(expBetween(50, 70)).toBe(1_944_982_992)
    expect(experienceCurve.at(-1)).toBe(611_816_384)
    expect(expBetween(1, 99)).toBe(11_821_373_589)
  })
})

describe('升級給點', () => {
  it('29 升 30 級得 1 點，level-up 事件與未分配點數一致', () => {
    const game = fightFrom({ level: 29, highestLevel: 29 }, experienceCurve[28] ?? 0)

    const events = killNext(game, 1)

    expect(events.filter(event => event.type === 'level-up')).toEqual([{ type: 'level-up', newLevel: 30, pointsGained: 1 }])
    expect(game.snapshot().character).toMatchObject({ level: 30, highestLevel: 30, unspentPoints: 1 })
  })

  it('28 升 29 級不給點', () => {
    const game = fightFrom({ level: 28, highestLevel: 28 }, experienceCurve[27] ?? 0)

    const events = killNext(game, 1)

    expect(events.filter(event => event.type === 'level-up')).toEqual([{ type: 'level-up', newLevel: 29, pointsGained: 0 }])
    expect(game.snapshot().character).toMatchObject({ level: 29, unspentPoints: 0 })
  })

  it('一次連升多級：28 級一次升到 32 級，只有 30 到 32 級各得 1 點，共 3 點', () => {
    const game = fightFrom({ level: 28, highestLevel: 28 }, expBetween(28, 32))

    const events = killNext(game, 1)

    expect(events.filter(event => event.type === 'level-up')).toEqual([
      { type: 'level-up', newLevel: 29, pointsGained: 0 },
      { type: 'level-up', newLevel: 30, pointsGained: 1 },
      { type: 'level-up', newLevel: 31, pointsGained: 1 },
      { type: 'level-up', newLevel: 32, pointsGained: 1 },
    ])
    expect(game.snapshot().character).toMatchObject({ level: 32, unspentPoints: 3 })
  })

  it('降級後升回到過的等級不再給點，超過最高等級才又給：最高 31 級、現在 30 級，升到 31 得 0 點、升到 32 得 1 點', () => {
    const game = fightFrom({ level: 30, highestLevel: 31, unspentPoints: 4 }, expBetween(30, 32))

    const events = killNext(game, 1)

    expect(events.filter(event => event.type === 'level-up')).toEqual([
      { type: 'level-up', newLevel: 31, pointsGained: 0 },
      { type: 'level-up', newLevel: 32, pointsGained: 1 },
    ])
    expect(game.snapshot().character).toMatchObject({ level: 32, highestLevel: 32, unspentPoints: 5 })
  })
})

describe('分配屬性點', () => {
  const withPoints = (unspentPoints: number, attributes: SaveData['character']['attributes']) =>
    createGameWithInventory(line(), emptyInventory, { character: { unspentPoints, attributes } })

  it('分配後屬性與衍生數值改變，可用點數減少，且不能再多分', () => {
    const game = withPoints(2, { str: 14, dex: 10, con: 12, int: 8, spi: 8 })
    expect(game.snapshot().character).toMatchObject({ unspentPoints: 2, derived: { meleeDamage: 15, meleeHit: 21, carryCapacity: 90 } })

    expect(game.dispatch({ type: 'allocate-points', points: { str: 2 } })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ unspentPoints: 0, attributes: { str: 16, dex: 10, con: 12, int: 8, spi: 8 }, derived: { meleeDamage: 16, meleeHit: 22, carryCapacity: 100 } })
    expect(game.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: false, reason: 'insufficient-points' })
  })

  it('可以分到精神', () => {
    const game = withPoints(1, { str: 8, dex: 8, con: 8, int: 8, spi: 8 })

    expect(game.dispatch({ type: 'allocate-points', points: { spi: 1 } })).toEqual({ ok: true })

    expect(game.snapshot().character?.attributes.spi).toBe(9)
  })

  it('屬性硬上限 35：剛好到 35 可以，再多整筆拒絕，同一筆裡其他屬性也不分配，原因是超過屬性上限', () => {
    const game = withPoints(5, { str: 33, dex: 20, con: 20, int: 20, spi: 20 })

    expect(game.dispatch({ type: 'allocate-points', points: { str: 3, dex: 1 } })).toEqual({ ok: false, reason: 'over-attribute-cap' })
    expect(game.snapshot().character).toMatchObject({ unspentPoints: 5, attributes: { str: 33, dex: 20 } })

    expect(game.dispatch({ type: 'allocate-points', points: { str: 2, dex: 1 } })).toEqual({ ok: true })
    expect(game.snapshot().character).toMatchObject({ unspentPoints: 2, attributes: { str: 35, dex: 21 } })

    expect(game.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: false, reason: 'over-attribute-cap' })
    expect(game.snapshot().character).toMatchObject({ unspentPoints: 2, attributes: { str: 35 } })
  })
})
