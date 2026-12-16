import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { cast, createCompanionGame } from './test-companions'
import { collect, collectUntil, createTestGame, monsterKind, scriptedRandom, singleMapWorld } from './test-support'

const row = (length: number) => '.'.repeat(length)
const arena = (spawns: Parameters<typeof parseMap>[2], options?: Parameters<typeof parseMap>[3]) => parseMap([row(14), row(14), row(14)], { x: 0, y: 1 }, spawns, options)
const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })

describe('下同伴指令', () => {
  it('建角前拒絕 no-character', () => {
    const game = createTestGame(singleMapWorld(arena([])))

    expect(game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'follow' } })).toEqual({ ok: false, reason: 'no-character' })
  })

  it('同伴不存在：單一編號找不到、對全部下令時一隻也沒有，都回 companion-not-found', () => {
    const game = createCompanionGame(arena([]))
    expect(game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'hold' } })).toEqual({ ok: false, reason: 'companion-not-found' })

    cast(game, 'conjure')

    expect(game.dispatch({ type: 'companion-command', companionId: 9, order: { kind: 'hold' } })).toEqual({ ok: false, reason: 'companion-not-found' })
    expect(game.snapshot().companions[0]?.mode).toBe('follow')
  })

  it('攻擊目標不存在：回 target-not-attackable，同伴模式不變（怪物進不了安全區，所以安全區那一支只有單元層能到，不在這裡測）', () => {
    const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 12, y: 1 } }]), { monsterKinds: { dummy } })
    cast(game, 'conjure')

    expect(game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 7 } })).toEqual({ ok: false, reason: 'target-not-attackable' })
    expect(game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'attack', monsterId: 0 } })).toEqual({ ok: false, reason: 'target-not-attackable' })
    expect(game.snapshot().companions[0]).toMatchObject({ mode: 'follow', target: null })
  })

  it('對全部下令：每隻同伴都切換模式；攻擊指令把目標記在快照上', () => {
    const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 9, y: 1 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
    cast(game, 'conjure', 0)
    cast(game, 'bowman', 1)

    expect(game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'hold' } })).toEqual({ ok: true })
    expect(game.snapshot().companions.map(companion => companion.mode)).toEqual(['hold', 'hold'])

    expect(game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'attack', monsterId: 1 } })).toEqual({ ok: true })
    expect(game.snapshot().companions.map(({ mode, target }) => ({ mode, target }))).toEqual([{ mode: 'attack', target: 1 }, { mode: 'attack', target: 1 }])

    expect(game.dispatch({ type: 'companion-command', companionId: 2, order: { kind: 'follow' } })).toEqual({ ok: true })
    expect(game.snapshot().companions.map(({ mode, target }) => ({ mode, target }))).toEqual([{ mode: 'attack', target: 1 }, { mode: 'follow', target: null }])
  })

  it('攻擊指令：打到目標死亡就回到跟隨', () => {
    const prey = monsterKind({ maxHp: 11 })
    const game = createCompanionGame(arena([{ kind: 'prey', at: { x: 6, y: 1 } }]), { monsterKinds: { prey }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })

    collectUntil(game, found => found.some(event => event.type === 'killed'))
    game.advance(20)

    expect(game.snapshot().companions[0]).toMatchObject({ mode: 'follow', target: null })
  })

  it('攻擊指令：目標離玩家超過同伴的追擊上限（10 格）就放棄，回到跟隨', () => {
    const game = createCompanionGame(parseMap([row(40)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 8, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    expect(game.snapshot().companions[0]).toMatchObject({ mode: 'attack', target: 1 })

    game.dispatch({ type: 'move', to: { x: 25, y: 0 } })
    collect(game, 6000)

    expect(game.snapshot().companions[0]).toMatchObject({ mode: 'follow', target: null })
  })

  it('解散：同伴消失並發 companion-dismissed（原因 command），名額釋出；可只解散其中一隻', () => {
    const game = createCompanionGame(arena([]))
    cast(game, 'conjure', 0)
    cast(game, 'bowman', 1)
    game.drainEvents()

    expect(game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'dismiss' } })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'companion-dismissed', companionId: 1, kind: 'guard', name: '護衛', reason: 'command' }])
    expect(game.snapshot().companions.map(companion => companion.id)).toEqual([2])
    expect(game.snapshot().companionSlots).toEqual({ used: 1, total: 2 })

    game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'dismiss' } })
    expect(game.snapshot().companions).toEqual([])
  })
})
