import { describe, expect, it } from 'vitest'
import { lootRules } from '../data/loot'
import type { LootTable } from '../data/loot'
import { STEP_MS } from './game'
import { parseMap } from './map'
import { collect, collectUntil, createGameWithCharacter, createTestGame, monsterKind, scriptedRandom, type TestGameOptions } from './test-support'
import type { GameEvent } from './events'

const line = (...xs: number[]) => parseMap(['..........'], { x: 0, y: 0 }, xs.map(x => ({ kind: 'dummy', at: { x, y: 0 } })))
const killed = (events: readonly GameEvent[]) => events.some(event => event.type === 'killed')
const lootEvents = (events: readonly GameEvent[]) => events.filter(event => event.type === 'loot-dropped')

const sword = { kind: 'item', itemId: 'sword', name: '短劍', rarity: 'common', enhancement: 0, quantity: 1 }

/**
 * 站在怪物旁一擊斃命（HP 1），之後的亂數依序是 rolls：先掉寶表的條目、再金幣的機率與數量。
 * 攻擊用掉前兩個亂數（命中 0.5、傷害浮動 0.5）。
 */
function killWithLoot(table: LootTable | undefined, rolls: readonly number[], monsterXs: readonly number[] = [1], rates: TestGameOptions['rates'] = {}) {
  const game = createGameWithCharacter(line(...monsterXs), {
    monsterKinds: { dummy: monsterKind({ maxHp: 1, loot: table }) },
    random: scriptedRandom(0.5, 0.5, ...rolls),
    rates,
  })
  game.dispatch({ type: 'attack', monsterId: 1 })
  const events = collectUntil(game, killed)
  return { game, events }
}

/** 普通的基準機率是 0.3（rarityRules），比例 4 封頂為必掉。 */
const swordOnly: LootTable = { entries: [{ itemId: 'sword', ratio: 4 }] }

describe('掉寶', () => {
  it('依掉寶表的條目順序抽選，再抽金幣：抽中的在擊殺格掉在地上，依序發出 loot-dropped', () => {
    const table: LootTable = {
      entries: [
        { itemId: 'sword' },
        { itemId: 'shell', ratio: 3 },
      ],
      gold: { min: 3, max: 5, chance: 0.5 },
    }

    const { game, events } = killWithLoot(table, [0.25, 0.95, 0.2, 0.99])

    expect(events.filter(event => event.type !== 'attack').map(event => event.type)).toEqual(['killed', 'exp-gained', 'loot-dropped', 'loot-dropped'])
    expect(lootEvents(events)).toEqual([
      { type: 'loot-dropped', groundItemId: 1, loot: sword, x: 1, y: 0 },
      { type: 'loot-dropped', groundItemId: 2, loot: { kind: 'gold', amount: 5 }, x: 1, y: 0 },
    ])
    expect(game.snapshot().groundItems.map(({ id, x, y, loot }) => ({ id, x, y, loot }))).toEqual([
      { id: 1, x: 1, y: 0, loot: sword },
      { id: 2, x: 1, y: 0, loot: { kind: 'gold', amount: 5 } },
    ])
  })

  it('機率沒抽中就什麼都不掉；金幣機率沒中時也不掉', () => {
    const table: LootTable = { entries: [{ itemId: 'sword' }], gold: { min: 3, max: 5, chance: 0.5 } }

    const { game, events } = killWithLoot(table, [0.5, 0.5, 0])

    expect(lootEvents(events)).toEqual([])
    expect(game.snapshot().groundItems).toEqual([])
  })

  it('金幣數量取 [min, max] 的整數：亂數 0 是下限、接近 1 是上限', () => {
    const gold = { min: 3, max: 5, chance: 1 }
    const amountOf = (roll: number) => killWithLoot({ entries: [], gold }, [0.1, roll]).game.snapshot().groundItems.map(item => item.loot)

    expect(amountOf(0)).toEqual([{ kind: 'gold', amount: 3 }])
    expect(amountOf(0.5)).toEqual([{ kind: 'gold', amount: 4 }])
    expect(amountOf(0.999)).toEqual([{ kind: 'gold', amount: 5 }])
  })

  it('掉落事件帶道具名稱與稀有度，稀有以上的也一樣能辨認', () => {
    const table: LootTable = {
      entries: [
        { itemId: 'blade', ratio: 100 },
        { itemId: 'crown', ratio: 100 },
      ],
      boss: true,
    }

    const { events } = killWithLoot(table, [0, 0])

    expect(lootEvents(events).map(event => event.type === 'loot-dropped' && event.loot)).toEqual([
      { kind: 'item', itemId: 'blade', name: '長劍', rarity: 'rare', enhancement: 0, quantity: 1 },
      { kind: 'item', itemId: 'crown', name: '王冠', rarity: 'epic', enhancement: 0, quantity: 1 },
    ])
  })

  it('沒有掉寶表的怪物什麼都不掉，也不消耗亂數', () => {
    const { game, events } = killWithLoot(undefined, [])

    expect(lootEvents(events)).toEqual([])
    expect(game.snapshot().groundItems).toEqual([])
  })

  it('掉寶表引用資料表裡沒有的道具：建立遊戲時就丟錯', () => {
    const table: LootTable = { entries: [{ itemId: 'nope' }] }

    expect(() => createTestGame(line(1), { monsterKinds: { dummy: monsterKind({ loot: table }) } })).toThrow('掉寶表引用了未知的道具：dummy → nope')
  })

  it('條目的比例必須是正數，否則建立遊戲時就丟錯', () => {
    for (const ratio of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const table: LootTable = { entries: [{ itemId: 'sword', ratio }] }

      expect(() => createTestGame(line(1), { monsterKinds: { dummy: monsterKind({ loot: table }) } }), String(ratio)).toThrow('掉寶表的比例必須是正數：dummy → sword')
    }
  })

  it('史詩道具只能放在首領的掉寶表：一般怪的掉寶表放了就在建立遊戲時丟錯，首領的掉寶表可以', () => {
    const entries = [{ itemId: 'crown' }]

    expect(() => createTestGame(line(1), { monsterKinds: { dummy: monsterKind({ loot: { entries } }) } })).toThrow('史詩道具只能放在首領的掉寶表：dummy → crown')
    expect(() => createTestGame(line(1), { monsterKinds: { dummy: monsterKind({ loot: { entries, boss: true } }) } })).not.toThrow()
  })
})

describe('稀有度機率', () => {
  const dropsAt = (itemId: string, ratio: number | undefined, roll: number, rates: Parameters<typeof killWithLoot>[3] = {}) => {
    const entry = ratio === undefined ? { itemId } : { itemId, ratio }
    const { game } = killWithLoot({ entries: [entry], boss: true }, [roll], [1], rates)
    return game.snapshot().groundItems.map(item => item.loot.kind === 'item' && item.loot.itemId)
  }

  it('條目機率 = min(1, 該道具稀有度的基準機率 × 比例)，比例預設 1：普通 0.3、稀有 0.01、首領史詩 0.012', () => {
    expect([dropsAt('sword', undefined, 0.29), dropsAt('sword', undefined, 0.31)]).toEqual([['sword'], []])
    expect([dropsAt('guardBook', undefined, 0.049), dropsAt('guardBook', undefined, 0.051)]).toEqual([['guardBook'], []])
    expect([dropsAt('blade', undefined, 0.0099), dropsAt('blade', undefined, 0.0101)]).toEqual([['blade'], []])
    expect([dropsAt('crown', undefined, 0.0119), dropsAt('crown', undefined, 0.0121)]).toEqual([['crown'], []])
  })

  it('比例把機率乘上去：稀有的比例 1.5 是 0.015，普通的比例 0.5 是 0.15', () => {
    expect([dropsAt('blade', 1.5, 0.0149), dropsAt('blade', 1.5, 0.0151)]).toEqual([['blade'], []])
    expect([dropsAt('sword', 0.5, 0.149), dropsAt('sword', 0.5, 0.151)]).toEqual([['sword'], []])
  })

  it('比例夠大就封頂為必掉：普通比例 4 時亂數再大也掉', () => {
    expect(dropsAt('sword', 4, 0.9999)).toEqual(['sword'])
  })

  it('掉寶倍率乘在算出的機率上：普通 0.3 在 3 倍是 0.9，必掉條目乘倍率後仍是 1', () => {
    expect([dropsAt('sword', undefined, 0.89, { drop: 3 }), dropsAt('sword', undefined, 0.91, { drop: 3 })]).toEqual([['sword'], []])
    expect(dropsAt('sword', 4, 0.9999, { drop: 50 })).toEqual(['sword'])
  })

  it('最大掉寶倍率 50 下首領史詩仍未必掉：0.012 × 50 = 0.6，亂數 0.61 不掉', () => {
    expect([dropsAt('crown', undefined, 0.59, { drop: 50 }), dropsAt('crown', undefined, 0.61, { drop: 50 })]).toEqual([['crown'], []])
    expect(dropsAt('crown', undefined, 0.9999, { drop: 50 })).toEqual([])
  })
})

describe('地上的道具消失', () => {
  it('停留 groundLifetimeMs 之後消失並發出 item-expired；之前都還在', () => {
    const { game } = killWithLoot(swordOnly, [0])
    const { timeMs, groundItems } = game.snapshot()
    expect(groundItems.map(item => item.expiresAt)).toEqual([timeMs + lootRules.groundLifetimeMs])

    const before = collect(game, lootRules.groundLifetimeMs - STEP_MS)
    expect(game.snapshot().groundItems).toHaveLength(1)
    expect(before.filter(event => event.type === 'item-expired')).toEqual([])

    const after = collect(game, STEP_MS)
    expect(game.snapshot().groundItems).toEqual([])
    expect(after).toEqual([{ type: 'item-expired', groundItemId: 1, loot: sword }])
  })

  it('消失之後不能再撿', () => {
    const { game } = killWithLoot(swordOnly, [0])
    game.advance(lootRules.groundLifetimeMs)

    expect(game.dispatch({ type: 'pick-up', groundItemId: 1 })).toEqual({ ok: false, reason: 'ground-item-not-found' })
  })

  it('走去撿的途中道具消失：撿取目標清除，角色停下', () => {
    const map = parseMap(['.'.repeat(400)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    const game = createGameWithCharacter(map, {
      monsterKinds: { dummy: monsterKind({ maxHp: 1, loot: swordOnly }) },
      random: scriptedRandom(0.5, 0.5, 0),
    })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, killed)
    game.dispatch({ type: 'move', to: { x: 399, y: 0 } })
    game.advance(50_000)
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    expect(game.snapshot().player.pickupTarget).toBe(1)

    game.advance(15_000)

    expect(game.snapshot().player.pickupTarget).toBeNull()
    expect(game.snapshot().groundItems).toEqual([])
    expect(game.snapshot().inventory.pack).toEqual([])
  })
})

describe('撿取指令', () => {
  it('角色走到道具旁（相鄰一格）才撿起：背包得到道具、地上少一件、發出 picked-up', () => {
    const { game } = killWithLoot(swordOnly, [0])
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(2000)
    expect(game.snapshot().player).toMatchObject({ x: 9, destination: null })

    expect(game.dispatch({ type: 'pick-up', groundItemId: 1 })).toEqual({ ok: true })
    game.advance(100)
    expect(game.snapshot().inventory.pack).toEqual([])
    expect(game.snapshot().player.pickupTarget).toBe(1)
    const events = collectUntil(game, found => found.some(event => event.type === 'picked-up'))

    expect(events.at(-1)).toEqual({ type: 'picked-up', groundItemId: 1, loot: sword })
    expect(game.snapshot().player.x).toBeCloseTo(2)
    expect(game.snapshot().player.pickupTarget).toBeNull()
    expect(game.snapshot().groundItems).toEqual([])
    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'sword', quantity: 1 }])
  })

  it('金幣一樣用撿的，累積在角色身上', () => {
    const { game } = killWithLoot({ entries: [], gold: { min: 4, max: 4, chance: 1 } }, [0, 0])
    expect(game.snapshot().inventory.gold).toBe(0)

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    const events = collectUntil(game, found => found.some(event => event.type === 'picked-up'))

    expect(events.at(-1)).toEqual({ type: 'picked-up', groundItemId: 1, loot: { kind: 'gold', amount: 4 } })
    expect(game.snapshot().inventory.gold).toBe(4)
  })

  it('同種的消耗品與雜物疊在同一格', () => {
    const table: LootTable = { entries: [{ itemId: 'shell', ratio: 4 }] }
    const { game } = killWithLoot(table, [0, 0, 0], [1, 1])
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'picked-up'))
    game.dispatch({ type: 'attack', monsterId: 2 })
    collectUntil(game, killed)
    game.dispatch({ type: 'pick-up', groundItemId: 2 })
    collectUntil(game, found => found.some(event => event.type === 'picked-up'))

    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'shell', quantity: 2 }])
  })

  it('撿取指令被拒：沒有這件道具、還沒建角', () => {
    const { game } = killWithLoot(swordOnly, [0])
    const noCharacter = createTestGame(line())

    expect(game.dispatch({ type: 'pick-up', groundItemId: 99 })).toEqual({ ok: false, reason: 'ground-item-not-found' })
    expect(noCharacter.dispatch({ type: 'pick-up', groundItemId: 1 })).toEqual({ ok: false, reason: 'no-character' })
  })

  it('撿取中改下移動指令：停止撿取，道具留在地上', () => {
    const { game } = killWithLoot(swordOnly, [0])
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(2000)
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    game.advance(100)

    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(3000)

    expect(game.snapshot().player).toMatchObject({ x: 9, pickupTarget: null })
    expect(game.snapshot().groundItems).toHaveLength(1)
    expect(game.snapshot().inventory.pack).toEqual([])
  })

  it('撿取與攻擊互相取代：下撿取指令不再追怪，下攻擊指令不再撿', () => {
    const { game } = killWithLoot(swordOnly, [0], [1, 6])

    game.dispatch({ type: 'attack', monsterId: 2 })
    expect(game.snapshot().player).toMatchObject({ target: 2, pickupTarget: null })

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    expect(game.snapshot().player).toMatchObject({ target: null, pickupTarget: 1 })

    game.dispatch({ type: 'attack', monsterId: 2 })
    expect(game.snapshot().player).toMatchObject({ target: 2, pickupTarget: null })
  })
})
