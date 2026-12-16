import { describe, expect, it } from 'vitest'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { cast, createCompanionGame } from './test-companions'
import { collect, collectUntil, monsterKind, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const arena = (spawns: Parameters<typeof parseMap>[2], options?: Parameters<typeof parseMap>[3]) => parseMap([row(14), row(14), row(14)], { x: 0, y: 1 }, spawns, options)
const monsterHits = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'attack' && event.attacker.kind === 'monster' ? [event.target] : []))

describe('怪物的目標：玩家或同伴', () => {
  it('被更近的同伴打到就轉攻擊同伴：怪物該步就轉向，不必等下一輪', () => {
    const brute = monsterKind({ maxHp: 500, attackIntervalMs: 1000 })
    const game = createCompanionGame(arena([{ kind: 'brute', at: { x: 6, y: 1 } }]), { monsterKinds: { brute }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    game.drainEvents()

    const events = collectUntil(game, found => monsterHits(found).length > 0)

    expect(events.filter(event => event.type === 'attack').map(event => (event.type === 'attack' ? event.attacker.kind : null))).toEqual(['companion', 'companion', 'monster'])
    expect(monsterHits(events)).toEqual([{ kind: 'companion', id: 1 }])
  })

  it('同伴和玩家一樣近時（嚴格小於才轉）怪物打玩家', () => {
    const brute = monsterKind({ maxHp: 500, attackIntervalMs: 1000 })
    const game = createCompanionGame(arena([{ kind: 'brute', at: { x: 2, y: 1 } }]), { monsterKinds: { brute }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()

    const events = collectUntil(game, found => monsterHits(found).length >= 2)

    expect(monsterHits(events)).toEqual([{ kind: 'player' }, { kind: 'player' }])
  })

  it('目標黏著：怪物鎖定同伴之後，玩家走到一樣近，它仍繼續打同伴', () => {
    const brute = monsterKind({ maxHp: 500, attackIntervalMs: 1000 })
    const game = createCompanionGame(arena([{ kind: 'brute', at: { x: 8, y: 1 } }]), { monsterKinds: { brute }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    collectUntil(game, found => monsterHits(found).length > 0)
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()

    const events = collect(game, 6000)

    expect(monsterHits(events).length).toBeGreaterThanOrEqual(4)
    expect(monsterHits(events).every(target => target.kind === 'companion')).toBe(true)
  })

  it('目標死亡就重選：同伴被打死後，怪物改打最近的玩家', () => {
    const killer = monsterKind({ maxHp: 500, attack: 30, attackIntervalMs: 1000 })
    const game = createCompanionGame(arena([{ kind: 'killer', at: { x: 6, y: 1 } }]), { monsterKinds: { killer }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    collectUntil(game, found => found.some(event => event.type === 'companion-died'))
    game.drainEvents()

    const events = collectUntil(game, found => monsterHits(found).length > 0, 10_000)

    expect(monsterHits(events)).toEqual([{ kind: 'player' }])
  })

  it('同伴和玩家都進了安全區，沒有合格的目標：怪物依既有規則放棄追擊、走回去', () => {
    const brute = monsterKind({ maxHp: 500, attackIntervalMs: 1000 })
    const map = parseMap([row(20), row(20), row(20)], { x: 0, y: 1 }, [{ kind: 'brute', at: { x: 6, y: 1 } }], { safeZone: [{ x: 12, y: 0, width: 8, height: 3 }] })
    const game = createCompanionGame(map, { monsterKinds: { brute }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    collectUntil(game, found => monsterHits(found).length > 0)
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'follow' } })
    game.dispatch({ type: 'move', to: { x: 18, y: 1 } })

    collectUntil(game, () => game.snapshot().monsters[0]?.mode === 'returning', 12_000)

    expect(game.snapshot().monsters[0]?.mode).toBe('returning')
  })

  it('同伴不會引來主動怪：只有玩家進了視野才會被主動怪盯上', () => {
    const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, maxHp: 500 })
    const game = createCompanionGame(parseMap([row(20)], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 6, y: 0 } }]), { monsterKinds: { wolf }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.drainEvents()

    collect(game, 3000)

    expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: 6 })
    expect(game.snapshot().companions[0]).toMatchObject({ x: 1 })
  })
})
