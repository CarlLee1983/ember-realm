import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap } from './map'
import { collectUntil, createGameWithInventory, monsterKind, noGear, scriptedRandom, spellSkillIds, type TestGameOptions, wearing } from './test-support'

/** 防禦 26 − 玩家防禦 6 = 打一下 20 點的主動怪，第一次出手在 1010 毫秒。 */
const brute = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 26, attackIntervalMs: 1000, maxHp: 500, defense: 3 })
const map = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 1, y: 0 } }])
const pack = [{ itemId: 'tonic', quantity: 1 }]

/** 數過亂數被取了幾次。 */
function counted(...values: number[]) {
  const next = scriptedRandom(...values)
  const calls = { count: 0 }
  return { calls, random: () => (calls.count += 1, next()) }
}

function hero(kind: MonsterKind, learned: readonly string[], options: TestGameOptions = {}, worn: Parameters<typeof wearing>[0] | null = null): Game {
  return createGameWithInventory(map, { gold: 0, pack, ...(worn ? wearing(worn) : noGear) }, { monsterKinds: { wolf: kind }, random: scriptedRandom(0.5), learned, ...options })
}

const use = (game: Game, skillId: string) => {
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot: 0 })
}
const untilMonsterHits = (game: Game) => collectUntil(game, found => found.some(isMonsterAttack))
const isMonsterAttack = (event: GameEvent) => event.type === 'attack' && event.attacker.kind === 'monster'
const hits = (events: readonly GameEvent[]) => events.filter(event => event.type === 'attack' && event.attacker.kind === 'player')
const lowHp = { hp: 40 }

describe('被動技能：學會即生效，不進快捷欄', () => {
  it('放上快捷欄被拒（passive-skill），也不能當成主動技能使用', () => {
    const game = hero(brute, ['grit'])

    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'grit' } })).toEqual({ ok: false, reason: 'passive-skill' })
    expect(game.snapshot().hotbar[0]).toBeNull()
  })

  it('存檔裡快捷欄放了被動技能：載入時清成空格', () => {
    const hotbar = [{ kind: 'skill' as const, skillId: 'grit' }, null, null, null, null, null, null, null]
    const game = hero(brute, ['grit'], { hotbar })

    expect(game.snapshot().hotbar[0]).toBeNull()
  })

  it('沒學會就沒有效果：HP 低也不減傷', () => {
    const game = hero(brute, [], { character: lowHp })

    expect(untilMonsterHits(game)).toContainEqual(expect.objectContaining({ type: 'attack', damage: 20 }))
  })
})

describe('被動：條件減傷（殘燼不熄式）', () => {
  it('HP 低於一半時受到的傷害減 20%（20 → 16），HP 高於一半時沒有效果', () => {
    const low = hero(brute, ['grit'], { character: lowHp })
    const high = hero(brute, ['grit'])

    expect(untilMonsterHits(low)).toContainEqual(expect.objectContaining({ type: 'attack', damage: 16 }))
    expect(untilMonsterHits(high)).toContainEqual(expect.objectContaining({ type: 'attack', damage: 20 }))
    expect(low.snapshot().character?.derived.damageReduction).toBe(20)
    expect(high.snapshot().character?.derived.damageReduction).toBe(0)
  })
})

describe('被動：提高反擊姿態的觸發機率', () => {
  const brigand = (learned: readonly string[], options: TestGameOptions = {}) => {
    const game = hero(brute, [...learned, 'riposteMaybe'], { random: scriptedRandom(0.5, 0.5, 0.6, 0.5), ...options })
    use(game, 'riposteMaybe')
    game.drainEvents()
    return game
  }

  it('姿態本身 30% 觸發，亂數 0.6 不觸發；HP 低時被動加 50% 變 80%，同一個亂數就觸發反擊（傷害 12 × 2 = 24）', () => {
    const plain = brigand(['echo'])
    const boosted = brigand(['echo'], { character: lowHp })

    expect(untilMonsterHits(plain).some(event => event.type === 'counter-struck')).toBe(false)
    expect(untilMonsterHits(boosted)).toContainEqual({ type: 'counter-struck', monsterId: 1, damage: 24 })
  })

  it('沒有姿態時被動不會憑空觸發反擊', () => {
    const game = hero(brute, ['echo'], { random: scriptedRandom(0.5, 0.5, 0.1, 0.5), character: lowHp })

    expect(untilMonsterHits(game).some(event => event.type === 'counter-struck')).toBe(false)
  })
})

describe('被動：條件加成傷害（亡命式）', () => {
  const dummy = monsterKind({ behaviour: 'passive', maxHp: 500, defense: 3, attackIntervalMs: 60_000 })

  it('HP 低於一半時物理出手傷害 +50%（12 → 18），HP 高於一半時沒有加成', () => {
    const low = hero(dummy, ['desperate'], { character: lowHp })
    const high = hero(dummy, ['desperate'])
    low.dispatch({ type: 'attack', monsterId: 1 })
    high.dispatch({ type: 'attack', monsterId: 1 })

    expect(hits(collectUntil(low, found => hits(found).length > 0))[0]).toMatchObject({ damage: 18 })
    expect(hits(collectUntil(high, found => hits(found).length > 0))[0]).toMatchObject({ damage: 12 })
  })
})

describe('被動：命中時依機率施加狀態（附毒式）', () => {
  const dummy = monsterKind({ behaviour: 'passive', maxHp: 500, attackIntervalMs: 60_000 })
  const strike = (game: Game) => {
    game.dispatch({ type: 'attack', monsterId: 1 })
    return collectUntil(game, found => hits(found).length > 0)
  }

  it('命中後中毒：怪物身上掛上持續傷害；亂數順序命中、傷害浮動、附毒機率（共 3 個）', () => {
    const { random, calls } = counted(0.5)
    const game = hero(dummy, ['sureVenom'], { random })

    const events = strike(game)

    expect(events).toContainEqual({ type: 'status-applied', target: { kind: 'monster', id: 1 }, status: 'dot', durationMs: 3000 })
    expect(game.snapshot().monsters[0]?.statuses).toEqual([{ kind: 'dot', strength: 5, stacks: 1, remainingMs: expect.any(Number) }])
    expect(calls.count).toBe(3)
  })

  it('機率沒中就不中毒；沒命中或怪物免疫時不取附毒的亂數', () => {
    const unlucky = hero(dummy, ['venomous'], { random: scriptedRandom(0.5, 0.5, 0.9) })
    const missing = counted(0.99)
    const miss = hero(dummy, ['sureVenom'], { random: missing.random })
    const immune = counted(0.5)
    const guarded = hero(monsterKind({ ...dummy, statusImmune: ['dot'] }), ['sureVenom'], { random: immune.random })

    expect(strike(unlucky).some(event => event.type === 'status-applied')).toBe(false)
    strike(miss)
    strike(guarded)
    expect(missing.calls.count).toBe(2)
    expect(immune.calls.count).toBe(2)
  })
})

describe('被動：武器類型條件的雙倍傷害（雙持式）', () => {
  const dummy = monsterKind({ behaviour: 'passive', maxHp: 500, attackIntervalMs: 60_000 })
  const strike = (game: Game) => {
    game.dispatch({ type: 'attack', monsterId: 1 })
    return hits(collectUntil(game, found => hits(found).length > 0))[0]
  }

  it('持雙短刃時命中雙倍傷害（（15 + 3 − 2）× 2 = 32），徒手時沒有效果也不取亂數', () => {
    const twins = hero(dummy, ['sureDouble'], {}, { weapon: 'twins' })
    const { random, calls } = counted(0.5)
    const bare = hero(dummy, ['sureDouble'], { random })

    expect(strike(twins)).toMatchObject({ damage: 32 })
    expect(strike(bare)).toMatchObject({ damage: 13 })
    expect(calls.count).toBe(2)
  })

  it('亂數順序：命中、傷害浮動、附毒機率、雙倍機率——附毒沒中（0.9 ≥ 0.5）、雙倍中（0.1 < 0.5）', () => {
    const game = hero(dummy, ['venomous', 'dualwield'], { random: scriptedRandom(0.5, 0.5, 0.9, 0.1) }, { weapon: 'twins' })

    const events = (game.dispatch({ type: 'attack', monsterId: 1 }), collectUntil(game, found => hits(found).length > 0))

    expect(hits(events)[0]).toMatchObject({ damage: 32 })
    expect(events.some(event => event.type === 'status-applied')).toBe(false)
  })
})

describe('增益直接加屬性點', () => {
  it('蠻力 +10 力量：衍生的近戰傷害 15 變 20，屬性欄位與存檔仍是 14、沒有多出未分配點數，結束後回復', () => {
    const game = hero(monsterKind({ attackIntervalMs: 60_000 }), spellSkillIds)
    const before = game.snapshot().character

    use(game, 'might')
    const during = game.snapshot().character
    game.advance(5000)

    expect(before).toMatchObject({ attributes: { str: 14 }, derived: { meleeDamage: 15 } })
    expect(during).toMatchObject({ attributes: { str: 14 }, unspentPoints: 0, derived: { meleeDamage: 20 } })
    expect(game.save(new Date('2026-12-15T00:00:00.000Z'))?.character.attributes.str).toBe(14)
    expect(game.snapshot().character).toMatchObject({ derived: { meleeDamage: 15 } })
  })
})
