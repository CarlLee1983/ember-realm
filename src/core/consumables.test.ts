import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { collect, createGameWithInventory, monsterKind, scriptedRandom, type TestGameOptions, noGear } from './test-support'

const map = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 8, y: 0 } }])
const bare = noGear
const pack = (...entries: [string, number][]) => ({ gold: 0, pack: entries.map(([itemId, quantity]) => ({ itemId, quantity })), ...bare })

function withPotions(entries: [string, number][], options: TestGameOptions = {}) {
  return createGameWithInventory(map, pack(...entries), { monsterKinds: { dummy: monsterKind() }, random: scriptedRandom(0.5, 0.5), ...options })
}

describe('藥水', () => {
  it('從快捷欄使用：HP 回復、數量減少，發出事件', () => {
    const game = withPotions([['tonic', 2]], { character: { hp: 50 } })
    game.dispatch({ type: 'set-hotbar', slot: 3, entry: { kind: 'item', itemId: 'tonic' } })

    expect(game.dispatch({ type: 'use-hotbar', slot: 3 })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ hp: 80, mp: 34 })
    expect(game.snapshot().inventory).toMatchObject({ weight: 1, pack: [{ item: { id: 'tonic' }, quantity: 1 }] })
    expect(game.snapshot().hotbar[3]).toMatchObject({ kind: 'item', quantity: 1 })
    expect(game.drainEvents()).toEqual([{ type: 'item-used', itemId: 'tonic', name: '傷藥', rarity: 'common', enhancement: 0, hp: 30, mp: 0, satiety: 0 }])
  })

  it('MP 藥水回復 MP；回復量不超過上限，事件記的是實際回復的量', () => {
    const game = withPotions([['elixir', 2], ['tonic', 1]], { character: { hp: 100, mp: 25 } })

    game.dispatch({ type: 'use-item', itemId: 'elixir' })
    game.dispatch({ type: 'use-item', itemId: 'tonic' })

    expect(game.snapshot().character).toMatchObject({ hp: 110, mp: 34 })
    expect(game.drainEvents()).toEqual([
      { type: 'item-used', itemId: 'elixir', name: '魔藥', rarity: 'common', enhancement: 0, hp: 0, mp: 9, satiety: 0 },
      { type: 'item-used', itemId: 'tonic', name: '傷藥', rarity: 'common', enhancement: 0, hp: 10, mp: 0, satiety: 0 },
    ])
  })

  it('use-item 指令（背包視窗的使用鈕）與快捷欄走同一套規則；最後一個用掉後從背包消失', () => {
    const game = withPotions([['tonic', 1]], { character: { hp: 1 } })

    expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: true })

    expect(game.snapshot().character?.hp).toBe(31)
    expect(game.snapshot().inventory.pack).toEqual([])
  })

  it('背包裡沒有了就被拒：HP 不變，快捷欄格子留著顯示 0 個', () => {
    const game = withPotions([['tonic', 1]], { character: { hp: 50 } })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'item', itemId: 'tonic' } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.drainEvents()

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: false, reason: 'item-not-found' })

    expect(game.snapshot().character?.hp).toBe(80)
    expect(game.snapshot().hotbar[0]).toMatchObject({ kind: 'item', item: { id: 'tonic' }, quantity: 0 })
    expect(game.drainEvents()).toEqual([])
  })

  it('不能使用的道具被拒、數量不變：沒有效果的消耗品、裝備、雜物', () => {
    const game = withPotions([['potion', 1], ['sword', 1], ['shell', 1]])

    expect(game.dispatch({ type: 'use-item', itemId: 'potion' })).toEqual({ ok: false, reason: 'not-usable' })
    expect(game.dispatch({ type: 'use-item', itemId: 'sword' })).toEqual({ ok: false, reason: 'not-usable' })
    expect(game.dispatch({ type: 'use-item', itemId: 'shell' })).toEqual({ ok: false, reason: 'not-usable' })
    expect(game.dispatch({ type: 'use-item', itemId: 'nope' })).toEqual({ ok: false, reason: 'item-not-found' })

    expect(game.snapshot().inventory.pack.map(entry => entry.item.id)).toEqual(['potion', 'sword', 'shell'])
  })

  it('用藥不算戰鬥：自然回復照常等待', () => {
    const game = withPotions([['tonic', 1]], { character: { hp: 50 } })

    game.dispatch({ type: 'use-item', itemId: 'tonic' })
    game.advance(1000)

    expect(game.snapshot().character?.hp).toBe(86)
  })

  it('用掉藥水讓負重換檔時發出 encumbrance-changed', () => {
    const game = withPotions([['tonic', 41]], { character: { hp: 50 } })
    game.drainEvents()

    game.dispatch({ type: 'use-item', itemId: 'tonic' })

    expect(game.drainEvents().map(event => event.type)).toEqual(['item-used', 'encumbrance-changed'])
  })
})

describe('回城', () => {
  function farFromTown(entries: [string, number][] = [['scroll', 2]]) {
    const game = withPotions(entries)
    game.dispatch({ type: 'set-hotbar', slot: 5, entry: { kind: 'item', itemId: 'scroll' } })
    game.dispatch({ type: 'move', to: { x: 6, y: 0 } })
    game.advance(1500)
    return game
  }

  it('用卷軸：回到城鎮出生點、清掉路徑與目標，發出 returned-to-settlement 與 save-due', () => {
    const game = farFromTown()
    game.dispatch({ type: 'attack', monsterId: 1 })
    expect(game.snapshot().player.x).toBeGreaterThan(5)
    game.drainEvents()

    expect(game.dispatch({ type: 'use-hotbar', slot: 5 })).toEqual({ ok: true })

    expect(game.snapshot().player).toEqual({ x: 0, y: 0, destination: null, target: null, pickupTarget: null, interactTarget: null })
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'scroll' }, quantity: 1 }])
    expect(game.drainEvents()).toEqual([
      { type: 'item-used', itemId: 'scroll', name: '卷軸', rarity: 'common', enhancement: 0, hp: 0, mp: 0, satiety: 0 },
      { type: 'returned-to-settlement', at: { x: 0, y: 0 } },
      { type: 'save-due' },
    ])
  })

  it('走在半路也能回城，之後不會繼續走', () => {
    const game = withPotions([['scroll', 1]])
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(700)

    game.dispatch({ type: 'return-to-settlement' })
    game.advance(2000)

    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0, destination: null })
  })

  it('return-to-settlement 指令從背包找卷軸，走同一條路；沒有卷軸就被拒、什麼都不變', () => {
    const game = farFromTown([['tonic', 1]])
    const before = game.snapshot().player
    game.drainEvents()

    expect(game.dispatch({ type: 'return-to-settlement' })).toEqual({ ok: false, reason: 'item-not-found' })

    expect(game.snapshot().player).toEqual(before)
    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'tonic' }, quantity: 1 }])
  })

  it('return-to-settlement 指令用掉一張卷軸', () => {
    const game = farFromTown()

    expect(game.dispatch({ type: 'return-to-settlement' })).toEqual({ ok: true })

    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0 })
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'scroll' }, quantity: 1 }])
  })

  it('回城解除怪物的追擊', () => {
    const game = withPotions([['scroll', 1]], { monsterKinds: { dummy: monsterKind({ attack: 20 }) } })
    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    game.advance(1500)
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(10)
    expect(game.snapshot().monsters[0]?.mode).toBe('aggro')

    game.drainEvents()

    game.dispatch({ type: 'return-to-settlement' })

    expect(game.snapshot().monsters[0]?.mode).toBe('idle')
    expect(collect(game, 3000).filter(event => event.type === 'attack')).toEqual([])
  })
})
