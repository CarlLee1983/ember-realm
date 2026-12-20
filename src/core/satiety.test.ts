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

describe('飽食度與遊戲時間', () => {
  it.each(['靜止', '移動', '戰鬥'])('%s時經過多個舊扣點週期也不扣飽食度', activity => {
    const arena = parseMap([row.repeat(5)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    const game = createGameWithInventory(arena, bag, { items, character: { satiety: 150 }, monsterKinds: { dummy: monsterKind({ maxHp: 10000 }) }, random: scriptedRandom(0.5) })
    if (activity === '移動') expect(game.dispatch({ type: 'move', to: { x: 45, y: 0 } })).toEqual({ ok: true })
    if (activity === '戰鬥') expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })

    const events = collect(game, 9000)

    if (activity === '移動') expect(game.snapshot().player.x).toBeGreaterThan(1)
    if (activity === '戰鬥') expect(events.some(event => event.type === 'attack')).toBe(true)
    expect(satietyOf(game)).toBe(150)
    expect(lowEvents(events)).toEqual([])
  })

  it('舊存檔保留原值，讀回後繼續推進時間也不扣點', () => {
    const game = fed(149)
    game.advance(2900)
    const save = game.save(new Date('2026-12-14T00:00:00.000Z'))
    if (!save) throw new Error('應該能存檔')

    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items, skills: testSkills, classes: testClasses, ...gearData, save })

    expect(satietyOf(loaded)).toBe(149)
    loaded.advance(30_000)
    expect(satietyOf(loaded)).toBe(149)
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
  const inArena = (satiety: number) => createGameWithInventory(arena, bag, { items, monsterKinds: { wolf }, character: { satiety }, random: scriptedRandom(0.5) })
  const die = (game: ReturnType<typeof inArena>) => collectUntil(game, events => events.some(event => event.type === 'player-died'))

  it.each([
    [1000, 900, 100],
    [250, 150, 100],
    [149, 49, 100],
    [5, 0, 5],
    [0, 0, 0],
  ])('一般模式從 %i 扣至 %i，事件記錄實際損失 %i', (before, after, lost) => {
    const game = inArena(before)
    const events = die(game)

    expect(satietyOf(game)).toBe(after)
    expect(events.find(event => event.type === 'player-died')).toMatchObject({ levelBefore: 1, satietyLost: lost })
    expect(lowEvents(events)).toEqual([])
  })

  it.each([[249, 149, 49], [150, 50, 0]])('從 %i 往下越過門檻只警告一次，讀檔後再死繼續扣點', (before, after, twice) => {
    const game = inArena(before)
    const events = die(game)
    expect(satietyOf(game)).toBe(after)
    expect(lowEvents(events)).toEqual([{ type: 'satiety-low', satiety: after }])
    const death = events.findIndex(event => event.type === 'player-died')
    expect(events.slice(death, death + 3).map(event => event.type)).toEqual(['player-died', 'satiety-low', 'save-due'])

    const save = game.save(new Date('2026-12-14T00:00:00.000Z'))
    if (!save) throw new Error('應該能存檔')
    const loaded = createGame({ world: singleMapWorld(arena), random: scriptedRandom(0.5), monsterKinds: { wolf }, items, skills: testSkills, classes: testClasses, ...gearData, save })
    expect(satietyOf(loaded)).toBe(after)
    const again = die(loaded)
    expect(lowEvents(again)).toEqual([])
    expect(satietyOf(loaded)).toBe(twice)

    expect(loaded.dispatch({ type: 'use-item', itemId: 'bread' })).toEqual({ ok: true })
    expect(lowEvents(loaded.drainEvents())).toEqual([])
    expect(satietyOf(loaded)).toBe(twice + 300)
  })

  it.each([150, 5])('休閒模式死亡保持原本的 %i 點', before => {
    const game = inArena(before)
    game.dispatch({ type: 'set-casual-mode', enabled: true })

    const events = die(game)

    expect(satietyOf(game)).toBe(before)
    expect(events.find(event => event.type === 'player-died')).toMatchObject({ satietyLost: 0 })
    expect(lowEvents(events)).toEqual([])
  })
})
