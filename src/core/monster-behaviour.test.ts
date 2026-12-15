import { describe, expect, it } from 'vitest'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { collectUntil, createGameWithCharacter, monsterKind, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const monsterAttacks = (events: readonly GameEvent[]) => events.filter(event => event.type === 'attack' && event.attacker.kind === 'monster')

describe('主動怪', () => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 20, attackIntervalMs: 1000, moveSpeed: 3 })
  const field = parseMap([row(20)], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 10, y: 0 } }])
  const start = () => createGameWithCharacter(field, { monsterKinds: { wolf }, random: scriptedRandom(0.5) })

  it('玩家站在視野（5 格）外它不動；一走進視野就追上去，追到旁邊並出手', () => {
    const game = start()
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(5000)

    expect(game.snapshot().player).toMatchObject({ x: 4, y: 0 })
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 10, mode: 'idle', behaviour: 'aggressive' })
    expect(game.drainEvents()).toEqual([])

    game.dispatch({ type: 'move', to: { x: 5, y: 0 } })
    game.advance(500)
    expect(game.snapshot().monsters[0]?.mode).toBe('aggro')

    const events = collectUntil(game, found => monsterAttacks(found).length > 0)
    expect(events).toContainEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 14 })
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 6, y: 0 })
  })

  it('玩家在安全區裡，即使就在視野內它也不動；一離開安全區才追', () => {
    const guarded = parseMap([row(20)], { x: 2, y: 0 }, [{ kind: 'wolf', at: { x: 6, y: 0 } }], { safeZone: [{ x: 0, y: 0, width: 4, height: 1 }] })
    const game = createGameWithCharacter(guarded, { monsterKinds: { wolf }, random: scriptedRandom(0.5) })
    game.advance(5000)

    expect(game.snapshot().monsters[0]).toMatchObject({ x: 6, mode: 'idle' })

    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(500)

    expect(game.snapshot().monsters[0]?.mode).toBe('aggro')
  })

  it('被動怪對視野內的玩家視而不見（對照組）', () => {
    const calm = monsterKind({ behaviour: 'passive', sightRange: 5, attack: 20 })
    const game = createGameWithCharacter(parseMap([row(20)], { x: 0, y: 0 }, [{ kind: 'calm', at: { x: 3, y: 0 } }]), { monsterKinds: { calm }, random: scriptedRandom(0.5) })
    game.advance(5000)

    expect(game.snapshot().monsters[0]).toMatchObject({ x: 3, mode: 'idle' })
    expect(game.drainEvents()).toEqual([])
  })
})

describe('追擊距離與脫戰', () => {
  const dummy = monsterKind({ behaviour: 'passive', attack: 20, attackIntervalMs: 1000, moveSpeed: 3, leashRange: 4 })
  const field = parseMap([row(30)], { x: 4, y: 0 }, [{ kind: 'dummy', at: { x: 5, y: 0 } }])

  it('追得離生成點超過 4 格就放棄：走回生成點、路上不出手，到了才補滿 HP', () => {
    const game = createGameWithCharacter(field, { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'attack'))
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 27, mode: 'aggro' })

    game.dispatch({ type: 'move', to: { x: 25, y: 0 } })
    const events = collectUntil(game, () => game.snapshot().monsters[0]?.mode === 'returning')
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 27, mode: 'returning' })
    expect(game.snapshot().monsters[0]?.x).toBeGreaterThan(9)

    const returning = collectUntil(game, () => game.snapshot().monsters[0]?.mode === 'idle')
    expect(monsterAttacks([...events, ...returning])).toHaveLength(0)
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 5, y: 0, hp: 40, mode: 'idle' })
  })

  it('回家路上被打也不會重新鎖定玩家；到家補滿 HP 後才又能被激怒', () => {
    const game = createGameWithCharacter(field, { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'attack'))
    game.dispatch({ type: 'move', to: { x: 25, y: 0 } })
    collectUntil(game, () => game.snapshot().monsters[0]?.mode === 'returning')

    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(10)

    expect(game.snapshot().monsters[0]?.mode).toBe('returning')
  })

  it('玩家進了安全區，追擊中的怪物同樣放棄並走回生成點補滿 HP', () => {
    const guarded = parseMap([row(12)], { x: 6, y: 0 }, [{ kind: 'dummy', at: { x: 8, y: 0 } }], { safeZone: [{ x: 0, y: 0, width: 3, height: 1 }] })
    const game = createGameWithCharacter(guarded, { monsterKinds: { dummy: { ...dummy, leashRange: 50 } }, random: scriptedRandom(0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'attack'))
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })

    collectUntil(game, () => game.snapshot().monsters[0]?.mode === 'returning')
    expect(game.snapshot().monsters[0]?.hp).toBe(27)
    collectUntil(game, () => game.snapshot().monsters[0]?.mode === 'idle')

    expect(game.snapshot().monsters[0]).toMatchObject({ x: 8, y: 0, hp: 40 })
  })
})

describe('重生', () => {
  const dummy = monsterKind({ maxHp: 13, respawnMs: 5000 })
  const rock = monsterKind({ name: '岩石', maxHp: 10_000 })
  const kinds = { dummy, rock }
  const killFirst = (game: ReturnType<typeof createGameWithCharacter>) => {
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'killed'))
  }

  it('被擊殺後過了 5 秒，在原本的生成點以滿 HP 重生，並發出 monster-respawned', () => {
    const game = createGameWithCharacter(parseMap([row(10)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 6, y: 0 } }]), { monsterKinds: kinds, random: scriptedRandom(0.5) })
    killFirst(game)
    expect(game.snapshot().monsters).toEqual([])
    game.drainEvents()

    game.advance(4990)
    expect(game.snapshot().monsters).toEqual([])
    expect(game.drainEvents()).toEqual([])

    game.advance(10)
    expect(game.snapshot().monsters).toEqual([{ id: 1, kind: 'dummy', name: '木樁', behaviour: 'passive', boss: false, tame: false, hp: 13, maxHp: 13, x: 6, y: 0, mode: 'idle', statuses: [], casting: null }])
    expect(game.drainEvents()).toEqual([{ type: 'monster-respawned', monsterId: 1 }])
  })

  it('生成點被玩家站著時，在半徑 2 格內最近的空格重生', () => {
    const map = parseMap([row(3) + '###'], { x: 0, y: 0 }, [
      { kind: 'dummy', at: { x: 2, y: 0 } },
      { kind: 'rock', at: { x: 1, y: 0 } },
    ])
    const game = createGameWithCharacter(map, { monsterKinds: kinds, random: scriptedRandom(0.5) })
    killFirst(game)
    game.dispatch({ type: 'move', to: { x: 2, y: 0 } })
    game.advance(5000)

    expect(game.snapshot().monsters.map(({ id, x }) => ({ id, x }))).toEqual([{ id: 1, x: 0 }, { id: 2, x: 1 }])
  })

  it('附近都沒有空格就等著，玩家讓出生成點之後才出現', () => {
    const map = parseMap([row(3) + '###'], { x: 0, y: 0 }, [
      { kind: 'dummy', at: { x: 2, y: 0 } },
      { kind: 'rock', at: { x: 1, y: 0 } },
      { kind: 'rock', at: { x: 0, y: 0 } },
    ])
    const game = createGameWithCharacter(map, { monsterKinds: kinds, random: scriptedRandom(0.5) })
    killFirst(game)
    game.dispatch({ type: 'move', to: { x: 2, y: 0 } })
    game.advance(8000)
    expect(game.snapshot().monsters.map(({ id }) => id)).toEqual([2, 3])

    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
    game.advance(500)

    expect(game.snapshot().monsters.map(({ id, x }) => ({ id, x }))).toEqual([{ id: 1, x: 2 }, { id: 2, x: 1 }, { id: 3, x: 0 }])
  })
})
