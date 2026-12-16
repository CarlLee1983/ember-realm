import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSaveText, serializeSave } from './save'
import { collectUntil, createGameWithCharacter, createTestGame, monsterKind, scriptedRandom, singleMapWorld, testItems, testSkills, saveGear, testClasses, gearData } from './test-support'
import type { LootTable } from '../data/loot'
import { rateRules } from '../data/rates'
import type { GameEvent } from './events'

const savedAt = new Date('2026-12-14T03:04:05.000Z')
const line = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
const monsterKinds = { dummy: monsterKind() }
const killed = (events: readonly GameEvent[]) => events.some(event => event.type === 'killed')
const lootOf = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'loot-dropped' ? [event.loot] : []))
const expOf = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'exp-gained' ? [event.amount] : []))

/** 站在 HP 1 的怪物旁一擊斃命（命中 0.5、傷害浮動 0.5），之後的亂數依序是 rolls：掉寶表條目、金幣機率、金幣數量。 */
function kill(rates: { exp?: number; gold?: number; drop?: number }, loot: LootTable | undefined, rolls: readonly number[] = [], exp = 12) {
  const game = createGameWithCharacter(line, { monsterKinds: { dummy: monsterKind({ maxHp: 1, exp, loot }) }, random: scriptedRandom(0.5, 0.5, ...rolls), rates })
  game.dispatch({ type: 'attack', monsterId: 1 })
  return collectUntil(game, killed)
}

describe('倍率預設與指令', () => {
  it('新遊戲預設經驗 10、金幣 10、掉寶 3（ADR 0004）', () => {
    expect(createTestGame(line, { monsterKinds }).snapshot().rates).toEqual({ exp: 10, gold: 10, drop: 3 })
  })

  it('倍率資料：範圍 1 到 50，下拉段數 1、2、3、5、10、20、50 都在範圍內、遞增，含最小值、最大值與三個預設值', () => {
    const { min, max, steps, defaults } = rateRules

    expect([min, max]).toEqual([1, 50])
    expect(steps).toEqual([1, 2, 3, 5, 10, 20, 50])
    expect([...steps].sort((a, b) => a - b)).toEqual(steps)
    for (const step of steps) expect(step).toBeGreaterThanOrEqual(min)
    for (const step of steps) expect(step).toBeLessThanOrEqual(max)
    expect(steps).toEqual(expect.arrayContaining([min, max, defaults.exp, defaults.gold, defaults.drop]))
  })

  it('set-rates 只改給了的項目，立即生效並發出 save-due', () => {
    const game = createGameWithCharacter(line, { monsterKinds, rates: { exp: 1, gold: 1, drop: 1 } })

    expect(game.dispatch({ type: 'set-rates', exp: 7.5, drop: 20 })).toEqual({ ok: true })

    expect(game.snapshot().rates).toEqual({ exp: 7.5, gold: 1, drop: 20 })
    expect(game.drainEvents()).toEqual([{ type: 'save-due' }])
  })

  it('值沒有變就不發 save-due', () => {
    const game = createGameWithCharacter(line, { monsterKinds, rates: { exp: 4 } })

    expect(game.dispatch({ type: 'set-rates', exp: 4 })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'set-rates' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([])
  })

  it('範圍是 1 到 50（含頭尾）：接受 50，51、0 與非有限數字整筆拒絕，其他項也不套用', () => {
    const game = createGameWithCharacter(line, { monsterKinds, rates: { exp: 2, gold: 3, drop: 4 } })

    expect(game.dispatch({ type: 'set-rates', exp: 1, gold: 50 })).toEqual({ ok: true })
    for (const bad of [0.99, 50.01, 51, 0, -1, Number.NaN, Infinity]) {
      expect(game.dispatch({ type: 'set-rates', drop: 5, exp: bad }), String(bad)).toEqual({ ok: false, reason: 'invalid-rate' })
    }

    expect(game.snapshot().rates).toEqual({ exp: 1, gold: 50, drop: 4 })
  })

  it('建角前不能調整', () => {
    expect(createTestGame(line, { monsterKinds }).dispatch({ type: 'set-rates', exp: 2 })).toEqual({ ok: false, reason: 'no-character' })
  })

  it('快照裡的倍率是凍結的，改它不影響遊戲', () => {
    const game = createGameWithCharacter(line, { monsterKinds, rates: { exp: 2 } })
    const { rates } = game.snapshot()

    expect(Object.isFrozen(rates)).toBe(true)
    expect(() => {
      ;(rates as { exp: number }).exp = 9
    }).toThrow()
    expect(game.snapshot().rates.exp).toBe(2)
  })
})

describe('經驗倍率', () => {
  it('擊殺的經驗是基礎經驗乘倍率後四捨五入', () => {
    expect(expOf(kill({ exp: 1 }, undefined))).toEqual([12])
    expect(expOf(kill({ exp: 10 }, undefined))).toEqual([120])
    expect(expOf(kill({ exp: 1.5 }, undefined, [], 11))).toEqual([17])
    expect(expOf(kill({ exp: 1.5 }, undefined, [], 7))).toEqual([11])
  })

  it('調整後立刻生效：同一隻怪重生後再殺，用新倍率', () => {
    const game = createGameWithCharacter(line, { monsterKinds: { dummy: monsterKind({ maxHp: 1, exp: 12, respawnMs: 1000 }) }, random: scriptedRandom(0.5, 0.5), rates: { exp: 1 } })
    game.dispatch({ type: 'attack', monsterId: 1 })
    const first = collectUntil(game, killed)
    game.dispatch({ type: 'set-rates', exp: 3 })
    game.advance(1000)
    game.dispatch({ type: 'attack', monsterId: 1 })
    const second = collectUntil(game, killed)

    expect([expOf(first), expOf(second)]).toEqual([[12], [36]])
  })
})

describe('金幣倍率', () => {
  const gold: LootTable = { entries: [], gold: { min: 3, max: 5, chance: 1 } }

  it('金幣數量乘倍率後四捨五入', () => {
    // 亂數 0.1 命中、0.5 取到 4：1 倍 4 枚、5 倍 20 枚、2.5 倍 10 枚、1.4 倍 5.6 → 6 枚。
    expect(lootOf(kill({ gold: 1 }, gold, [0.1, 0.5]))).toEqual([{ kind: 'gold', amount: 4 }])
    expect(lootOf(kill({ gold: 5 }, gold, [0.1, 0.5]))).toEqual([{ kind: 'gold', amount: 20 }])
    expect(lootOf(kill({ gold: 2.5 }, gold, [0.1, 0.5]))).toEqual([{ kind: 'gold', amount: 10 }])
    expect(lootOf(kill({ gold: 1.4 }, gold, [0.1, 0.5]))).toEqual([{ kind: 'gold', amount: 6 }])
  })
})

describe('掉寶倍率', () => {
  const sword = { kind: 'item', itemId: 'sword', name: '短劍', rarity: 'common', enhancement: 0, quantity: 1 }
  /** 普通的基準機率 0.3（rarityRules）乘 ratio 就是條目機率。 */
  const swordAt = (ratio: number): LootTable => ({ entries: [{ itemId: 'sword', ratio }] })

  it('機率乘倍率：比例 1/3 的普通條目（機率 0.1）在 3 倍時等同 0.3', () => {
    expect(lootOf(kill({ drop: 3 }, swordAt(1 / 3), [0.29]))).toEqual([sword])
    expect(lootOf(kill({ drop: 3 }, swordAt(1 / 3), [0.31]))).toEqual([])
    expect(lootOf(kill({ drop: 1 }, swordAt(1 / 3), [0.29]))).toEqual([])
  })

  it('封頂於必定掉落：機率 0.42 的條目在 3 倍時，亂數再大也掉', () => {
    expect(lootOf(kill({ drop: 3 }, swordAt(1.4), [0.9999]))).toEqual([sword])
  })

  it('金幣的掉落機率也乘掉寶倍率', () => {
    const gold: LootTable = { entries: [], gold: { min: 4, max: 4, chance: 0.2 } }

    expect(lootOf(kill({ drop: 3 }, gold, [0.61, 0]))).toEqual([])
    expect(lootOf(kill({ drop: 3 }, gold, [0.59, 0]))).toEqual([{ kind: 'gold', amount: 4 }])
  })
})

describe('倍率存檔', () => {
  it('存出再讀入保留倍率', () => {
    const game = createGameWithCharacter(line, { monsterKinds, rates: { exp: 1 } })
    game.dispatch({ type: 'set-rates', exp: 12, gold: 2, drop: 9.5 })

    const saved = game.save(savedAt)
    const parsed = parseSaveText(serializeSave(saved ?? ({} as never)), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    const loaded = createGame({ world: singleMapWorld(line), random: mulberry32(1), monsterKinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(saved?.rates).toEqual({ exp: 12, gold: 2, drop: 9.5 })
    expect(loaded.snapshot().rates).toEqual({ exp: 12, gold: 2, drop: 9.5 })
  })

  it('倍率在範圍內但不在下拉段數裡（例如 30）的存檔照樣能讀，存檔含 50 可讀', () => {
    const save = createGameWithCharacter(line, { monsterKinds }).save(savedAt)
    if (!save) throw new Error('已建角的遊戲應該能存檔')

    const parsed = parseSaveText(JSON.stringify({ ...save, rates: { exp: 30, gold: 50, drop: 1 } }), testClasses, saveGear)

    expect(parsed).toMatchObject({ ok: true, save: { rates: { exp: 30, gold: 50, drop: 1 } } })
  })

  it('存檔缺倍率或倍率超出範圍就被拒絕', () => {
    const save = createGameWithCharacter(line, { monsterKinds }).save(savedAt)
    if (!save) throw new Error('已建角的遊戲應該能存檔')
    const { rates: _omitted, ...withoutRates } = save

    expect(parseSaveText(JSON.stringify(withoutRates), testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'rates' })
    expect(parseSaveText(JSON.stringify({ ...save, rates: { ...save.rates, gold: 51 } }), testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'rates.gold' })
    expect(parseSaveText(JSON.stringify({ ...save, rates: { ...save.rates, exp: 0.5 } }), testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'rates.exp' })
  })
})
