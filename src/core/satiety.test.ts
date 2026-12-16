import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { collect, collectUntil, createGameWithInventory, gearData, monsterKind, noGear, scriptedRandom, singleMapWorld, testClasses, testItems, testSkills, type TestGameOptions } from './test-support'
import { mulberry32 } from './random'
import type { GameEvent } from './events'

const row = '..........'
const items = { ...testItems, bread: { name: '麵餅', kind: 'consumable' as const, rarity: 'common' as const, weight: 1, price: 6, use: { kind: 'eat' as const, satiety: 300 } } }
const bag = { gold: 0, pack: [{ itemId: 'bread', quantity: 2 }], ...noGear }
const map = parseMap([row], { x: 0, y: 0 })

/** 角色的飽食度、HP 設成指定值（經存檔注入）。 */
function fed(satiety: number, options: TestGameOptions = {}, hp = 50) {
  return createGameWithInventory(map, bag, { items, character: { satiety, hp }, ...options })
}
const satietyOf = (game: ReturnType<typeof fed>) => game.snapshot().character?.satiety
const lowEvents = (events: readonly GameEvent[]) => events.filter(event => event.type === 'satiety-low')

describe('飽食度下降', () => {
  it('新角色從 1000 開始；每 3000 毫秒掉 1 點，不受倍率影響', () => {
    const game = fed(1000, { rates: { exp: 50, gold: 50, drop: 50 } })
    expect(game.snapshot().character).toMatchObject({ satiety: 1000, satietyMax: 1000, satietyLow: false })

    game.advance(2950)
    expect(satietyOf(game)).toBe(1000)
    game.advance(50)
    expect(satietyOf(game)).toBe(999)
    game.advance(30_000)
    expect(satietyOf(game)).toBe(989)
  })

  it('降到 0 就停在 0', () => {
    const game = fed(1)

    game.advance(12_000)

    expect(satietyOf(game)).toBe(0)
  })

  it('載入存檔不補扣：存出再讀入的飽食度不變，下降從載入後重新累積', () => {
    const game = fed(500)
    game.advance(2900)
    const save = game.save(new Date('2026-12-14T00:00:00.000Z'))
    if (!save) throw new Error('應該能存檔')

    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items, skills: testSkills, classes: testClasses, ...gearData, save })

    expect(loaded.snapshot().character?.satiety).toBe(500)
    loaded.advance(2900)
    expect(loaded.snapshot().character?.satiety).toBe(500)
  })

  it('往下越過門檻發一次 satiety-low；已在門檻下、上升越過都不發', () => {
    const game = fed(150)
    expect(game.drainEvents()).toEqual([])

    expect(lowEvents(collect(game, 3000))).toEqual([{ type: 'satiety-low', satiety: 149 }])
    expect(lowEvents(collect(game, 9000))).toEqual([])
    expect(satietyOf(game)).toBe(146)

    game.dispatch({ type: 'use-item', itemId: 'bread' })
    expect(lowEvents(game.drainEvents())).toEqual([])
    expect(satietyOf(game)).toBe(446)
  })
})

describe('飽食度與自然回復', () => {
  it('剛好在門檻（150）時照常回復；低於門檻（149）整個停止，吃了就恢復', () => {
    const atEdge = fed(150)
    atEdge.advance(2000)
    expect(atEdge.snapshot().character?.hp).toBeGreaterThan(50)

    const hungry = fed(149)
    collect(hungry, 20_000)
    expect(hungry.snapshot().character?.hp).toBe(50)

    hungry.dispatch({ type: 'use-item', itemId: 'bread' })
    collect(hungry, 10_000)
    expect(hungry.snapshot().character?.hp).toBeGreaterThan(50)
  })

  it('餓了仍然能戰鬥與用藥', () => {
    const arena = parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    const game = createGameWithInventory(arena, { gold: 0, pack: [{ itemId: 'tonic', quantity: 1 }], ...noGear }, { items, character: { satiety: 0, hp: 50 }, monsterKinds: { dummy: monsterKind({ maxHp: 30 }) }, random: scriptedRandom(0.5) })

    expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
    expect(collectUntil(game, events => events.some(event => event.type === 'killed')).some(event => event.type === 'killed')).toBe(true)
  })
})

describe('食物', () => {
  it('補回固定量並事件帶實際恢復量；補到上限為止', () => {
    const game = fed(900)

    expect(game.dispatch({ type: 'use-item', itemId: 'bread' })).toEqual({ ok: true })

    expect(satietyOf(game)).toBe(1000)
    expect(game.drainEvents()[0]).toMatchObject({ type: 'item-used', itemId: 'bread', hp: 0, mp: 0, satiety: 100 })
  })

  it('已滿時被拒為 satiety-full，食物不消耗', () => {
    const game = fed(1000)

    expect(game.dispatch({ type: 'use-item', itemId: 'bread' })).toEqual({ ok: false, reason: 'satiety-full' })
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'bread' }, quantity: 2 }])
  })

  it('超重時照常能吃', () => {
    const game = createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'bread', quantity: 1 }, { itemId: 'shell', quantity: 80 }], ...noGear }, { items, character: { satiety: 100 } })
    expect(game.snapshot().inventory.load).toBe('overloaded')

    expect(game.dispatch({ type: 'use-item', itemId: 'bread' })).toEqual({ ok: true })
  })
})

describe('死亡重生的飽食度', () => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 1000, attackIntervalMs: 1000 })
  const arena = parseMap([row], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }])
  const dieWith = (satiety: number) => {
    const game = createGameWithInventory(arena, bag, { items, monsterKinds: { wolf }, character: { satiety }, random: scriptedRandom(0.5) })
    collectUntil(game, events => events.some(event => event.type === 'player-died'))
    return satietyOf(game as never)
  }

  it('低於門檻補到 220；已在門檻以上不動', () => {
    expect(dieWith(5)).toBe(220)
    expect(dieWith(149)).toBe(220)
    expect(dieWith(600)).toBeLessThanOrEqual(600)
    expect(dieWith(600)).toBeGreaterThanOrEqual(590)
  })
})
