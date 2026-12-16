import { describe, expect, it } from 'vitest'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { cast, createCompanionGame } from './test-companions'
import { collect, collectUntil, monsterKind, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const companionAttacks = (events: readonly GameEvent[]) => events.filter(event => event.type === 'attack' && event.attacker.kind === 'companion')

describe('同伴生成與時限', () => {
  it('召喚後出現在玩家旁最近的空格：發 companion-spawned，快照列出它', () => {
    const game = createCompanionGame(parseMap([row(10)], { x: 0, y: 0 }))

    expect(cast(game, 'conjure')).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([
      { type: 'skill-used', skillId: 'conjure', name: '召護衛' },
      { type: 'companion-spawned', companionId: 1, kind: 'guard', name: '護衛', x: 1, y: 0 },
    ])
    expect(game.snapshot().companions).toEqual([{ id: 1, kind: 'guard', name: '護衛', hireId: null, art: 'ash-beetle', x: 1, y: 0, hp: 40, maxHp: 40, mode: 'follow', target: null, pending: false, remainingMs: 60_000, slots: 1, buffs: [], shield: 0 }])
  })

  it('旁邊沒有空格就待生成：時限照常遞減，空格一出現就現身', () => {
    const crowded = parseMap([row(2)], { x: 0, y: 0 }, [{ kind: 'blocker', at: { x: 1, y: 0 } }])
    const game = createCompanionGame(crowded, { monsterKinds: { blocker: monsterKind({ maxHp: 1, respawnMs: 600_000 }) }, random: scriptedRandom(0.5) })

    cast(game, 'conjure')
    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'conjure', name: '召護衛' }])
    expect(game.snapshot().companions[0]).toMatchObject({ pending: true, remainingMs: 60_000 })

    game.advance(1000)
    expect(game.snapshot().companions[0]).toMatchObject({ pending: true, remainingMs: 59_000 })

    game.dispatch({ type: 'attack', monsterId: 1 })
    const events = collectUntil(game, found => found.some(event => event.type === 'companion-spawned'))

    expect(events).toContainEqual({ type: 'companion-spawned', companionId: 1, kind: 'guard', name: '護衛', x: 1, y: 0 })
    expect(game.snapshot().companions[0]).toMatchObject({ pending: false, x: 1, y: 0 })
  })

  it('時限到就移除並發 companion-expired，名額隨之釋出', () => {
    const game = createCompanionGame(parseMap([row(10)], { x: 0, y: 0 }))
    cast(game, 'brief')
    game.drainEvents()

    const events = collect(game, 3000)

    expect(events).toEqual([{ type: 'companion-expired', companionId: 1, kind: 'guard', name: '護衛' }])
    expect(game.snapshot().companions).toEqual([])
    expect(game.snapshot().companionSlots).toEqual({ used: 0, total: 2 })
  })
})

describe('跟隨與瞬移', () => {
  it('跟隨玩家：玩家走遠，同伴停在離玩家 2 格（followDistance）以內', () => {
    const game = createCompanionGame(parseMap([row(30)], { x: 0, y: 0 }))
    cast(game, 'conjure')
    game.dispatch({ type: 'move', to: { x: 20, y: 0 } })

    game.advance(6000)

    expect(game.snapshot().player).toMatchObject({ x: 20, y: 0 })
    expect(game.snapshot().companions[0]).toMatchObject({ x: 18, y: 0 })
  })

  it('不主動遠距索敵：視野內閒置的怪物它不理', () => {
    const idle = monsterKind({ maxHp: 40 })
    const game = createCompanionGame(parseMap([row(12)], { x: 0, y: 0 }, [{ kind: 'idle', at: { x: 8, y: 0 } }]), { monsterKinds: { idle } })
    cast(game, 'conjure')
    game.drainEvents()

    const events = collect(game, 3000)

    expect(companionAttacks(events)).toEqual([])
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 40, mode: 'idle' })
    expect(game.snapshot().companions[0]).toMatchObject({ x: 1, y: 0 })
  })

  it('離玩家超過 8 格（teleportDistance）就瞬移到玩家旁最近的空格', () => {
    const game = createCompanionGame(parseMap([row(40)], { x: 0, y: 0 }))
    cast(game, 'slowpoke')
    game.dispatch({ type: 'move', to: { x: 30, y: 0 } })

    let jump: { readonly from: number; readonly to: number; readonly playerX: number } | null = null
    for (let elapsed = 0; elapsed < 8000 && !jump; elapsed += 10) {
      const before = game.snapshot().companions[0]?.x ?? 0
      game.advance(10)
      const after = game.snapshot().companions[0]?.x ?? 0
      if (after - before > 5) jump = { from: before, to: after, playerX: game.snapshot().player.x }
    }

    expect(jump).not.toBeNull()
    expect(jump?.from).toBeLessThan(3)
    expect(jump?.to).toBe(Math.round(jump?.playerX ?? 0) - 1)
  })
})

describe('定點待命', () => {
  it('待命的同伴留在原格，不跟著玩家、也不主動打玩家鎖定的怪', () => {
    const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
    const game = createCompanionGame(parseMap([row(12)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 8, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const events = collect(game, 3000)

    expect(companionAttacks(events)).toEqual([])
    expect(game.snapshot().companions[0]).toMatchObject({ mode: 'hold', x: 1, y: 0 })
    expect(game.snapshot().player.x).toBeGreaterThan(5)
  })
})

describe('HP：回復與歸零', () => {
  it('只在安全區內回復：每 5 秒回最大 HP 的 5%（2 點）；戰鬥中與野外都不回', () => {
    const striker = monsterKind({ maxHp: 26, attack: 20, attackIntervalMs: 1500 })
    const map = parseMap([row(24)], { x: 0, y: 0 }, [{ kind: 'striker', at: { x: 5, y: 0 } }], { safeZone: [{ x: 14, y: 0, width: 10, height: 1 }] })
    const game = createCompanionGame(map, { monsterKinds: { striker }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    collectUntil(game, events => events.some(event => event.type === 'killed'))
    expect(game.snapshot().companions[0]).toMatchObject({ hp: 22 })

    game.advance(8000)
    expect(game.snapshot().companions[0]).toMatchObject({ hp: 22 })

    game.dispatch({ type: 'move', to: { x: 18, y: 0 } })
    collectUntil(game, () => Math.round(game.snapshot().companions[0]?.x ?? 0) >= 14)
    game.advance(4900)
    expect(game.snapshot().companions[0]).toMatchObject({ hp: 22 })
    game.advance(200)
    expect(game.snapshot().companions[0]).toMatchObject({ hp: 24 })
    game.advance(5000)
    expect(game.snapshot().companions[0]).toMatchObject({ hp: 26 })
  })

  it('HP 歸零就移除：發 companion-died，不掉寶、不給經驗', () => {
    const brute = monsterKind({ maxHp: 500, attack: 30, attackIntervalMs: 1000, exp: 10, loot: { entries: [{ itemId: 'shell', ratio: 4 }] } })
    const game = createCompanionGame(parseMap([row(12)], { x: 0, y: 0 }, [{ kind: 'brute', at: { x: 6, y: 0 } }]), { monsterKinds: { brute }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })

    const events = collectUntil(game, found => found.some(event => event.type === 'companion-died'))

    expect(events).toContainEqual({ type: 'companion-died', companionId: 1, kind: 'guard', name: '護衛' })
    expect(events.some(event => event.type === 'exp-gained' || event.type === 'loot-dropped' || event.type === 'killed')).toBe(false)
    expect(game.snapshot().companions).toEqual([])
    expect(game.snapshot().groundItems).toEqual([])
  })
})
