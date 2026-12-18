import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { Game } from './game'
import { parseMap } from './map'
import { createGameWithCharacter, monsterKind, scriptedRandom, testSkills, wearing, createGameWithInventory } from './test-support'

/** 不還手的靶：被命中、沒死時才吃得到重擊附帶的狀態。 */
const dummy = monsterKind({ maxHp: 100, attackIntervalMs: 60_000 })
const pair = parseMap(['.....'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 2, y: 0 } }])

function arena(random: number[], kind: MonsterKind = dummy): Game {
  return createGameWithCharacter(pair, { monsterKinds: { dummy: kind }, random: scriptedRandom(...random), learned: ['thump', 'thumpMaybe'] })
}

function useSkill(game: Game, skillId: string) {
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot: 0 })
}

const stunned = (game: Game) => game.snapshot().monsters.map(monster => monster.statuses.map(status => status.kind))

describe('重擊附帶狀態（onHit）', () => {
  it('自身圓重擊命中的每隻怪物都吃到暈眩，事件依範圍順序：先重擊傷害、再附帶狀態', () => {
    const game = arena([0.5])

    expect(useSkill(game, 'thump')).toEqual({ ok: true })

    expect(game.drainEvents().filter(event => event.type !== 'save-due')).toEqual([
      { type: 'skill-used', skillId: 'thump', name: '震擊' },
      { type: 'attack', skillId: 'thump', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 13 },
      { type: 'status-applied', target: { kind: 'monster', id: 1 }, status: 'stun', durationMs: 2000 },
      { type: 'attack', skillId: 'thump', attacker: { kind: 'player' }, target: { kind: 'monster', id: 2 }, hit: true, damage: 13 },
      { type: 'status-applied', target: { kind: 'monster', id: 2 }, status: 'stun', durationMs: 2000 },
    ])
    expect(stunned(game)).toEqual([['stun'], ['stun']])
  })

  it('機率由 chance 決定：亂數 0.5 低於六成就暈、0.7 高於六成不暈；亂數順序是命中、傷害浮動、附帶狀態', () => {
    const lands = arena([0.5, 0.5, 0.5])
    const misses = arena([0.5, 0.5, 0.7])

    useSkill(lands, 'thumpMaybe')
    useSkill(misses, 'thumpMaybe')

    expect(stunned(lands)[0]).toEqual(['stun'])
    expect(stunned(misses)[0]).toEqual([])
  })

  it('沒命中、或這一擊把怪物打死，都不會附帶狀態', () => {
    const missed = arena([0.99, 0.5])
    const killed = arena([0.5], monsterKind({ maxHp: 10, attackIntervalMs: 60_000 }))

    useSkill(missed, 'thump')
    useSkill(killed, 'thump')

    expect(stunned(missed)).toEqual([[], []])
    expect(killed.drainEvents().some(event => event.type === 'status-applied')).toBe(false)
  })

  it('免疫那種狀態的怪物不吃，其他怪物照吃；免疫的不取機率亂數', () => {
    const golem = monsterKind({ maxHp: 100, attackIntervalMs: 60_000, statusImmune: ['stun'] })
    const game = arena([0.5], golem)

    useSkill(game, 'thump')

    expect(stunned(game)).toEqual([[], []])
  })

  it('手上拿什麼武器都一樣：持單手刃出手，附帶狀態照樣生效', () => {
    const game = createGameWithInventory(pair, { gold: 0, pack: [], ...wearing({ weapon: 'sword' }) }, { monsterKinds: { dummy }, random: scriptedRandom(0.5), learned: ['thump'] })

    useSkill(game, 'thump')

    expect(stunned(game)).toEqual([['stun'], ['stun']])
  })

  it('開局檢查重擊的 onHit：機率超出 0 到 1 就丟例外', () => {
    const bad = { ...testSkills, thump: { ...testSkills.thump!, effect: { kind: 'strike' as const, damageMultiplier: 1, hitBonus: 0, onHit: { status: 'stun' as const, chance: 0, durationMs: 2000 } } } }

    expect(() => createGameWithCharacter(pair, { skills: bad, monsterKinds: { dummy } })).toThrow('命中附帶狀態的機率')
  })
})
