import { describe, expect, it } from 'vitest'
import { withExpeditionCapacity } from '../adventure'
import type { Items } from '../data/items'
import type { Attributes } from './character'
import { createGame } from './game'
import { parseMap, type NpcDef } from './map'
import { mulberry32 } from './random'
import { parseSaveText, serializeSave, type SaveData } from './save'
import { createGameWithInventory, singleMapWorld, saveGear, testClasses, testItems, testSkills, gearData, noGear } from './test-support'

const items: Items = {
  ...testItems,
  reset: { name: '屬性重置道具', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'reset-attributes' } },
}

const map = parseMap(['..........'], { x: 0, y: 0 })
const bare = noGear
const savedAt = new Date('2026-12-15T00:00:00.000Z')
const scroll = { itemId: 'reset', quantity: 1 }
const base = { str: 8, dex: 8, con: 8, int: 8, spi: 8 }

/** 降級過（目前 35 級、到過 40 級）且用過 2 顆精華的角色：升級池 11、精華池 2，其餘點數共 13。 */
const veteran = {
  level: 35,
  highestLevel: 40,
  essenceUsed: 2,
  unspentPoints: 5,
  hp: 518,
  mp: 170,
  attributes: { str: 20, dex: 10, con: 20, int: 8, spi: 20 },
}

function resetGame(character: Partial<SaveData['character']> = veteran, pack = [scroll]) {
  return createGameWithInventory(map, { gold: 0, pack, ...bare }, { items, character })
}

/** 建角池 12 點：力 12、敏 10、體 12、智 8、精 10（精神建角上限 10，剛好頂到）。 */
const creation = { str: 4, dex: 2, con: 4, int: 0, spi: 2 }
const extra = { str: 6, dex: 0, con: 0, int: 4, spi: 0 }

describe('重置屬性：三池', () => {
  it('快照給彈出層需要的資料：建角池、建角上限、升級池、精華池與硬上限（降級過、用過精華的角色）', () => {
    const { character } = resetGame().snapshot()

    expect(character?.reset).toEqual({
      base,
      creationPoints: 12,
      creationCaps: { str: 18, dex: 16, con: 16, int: 16, spi: 10 },
      levelPoints: 11,
      essencePoints: 2,
      extraPoints: 13,
      attributeCap: 35,
    })
  })

  it('沒降級的 30 級角色：升級池 1、沒用過精華時精華池 0', () => {
    const { character } = resetGame({ level: 30, highestLevel: 30 }).snapshot()

    expect(character?.reset).toMatchObject({ levelPoints: 1, essencePoints: 0, extraPoints: 1 })
  })

  it('30 級以前沒有升級池', () => {
    const { character } = resetGame({ level: 12, highestLevel: 12 }).snapshot()

    expect(character?.reset).toMatchObject({ levelPoints: 0, extraPoints: 0 })
  })
})

describe('重置屬性：使用道具', () => {
  it('use-item 與 use-hotbar 都不直接生效，回報 needs-allocation，道具不消耗、屬性不變', () => {
    const game = createGameWithInventory(map, { gold: 0, pack: [scroll], ...bare }, { items, character: veteran, hotbar: [{ kind: 'item', itemId: 'reset' }, null, null, null, null, null, null, null] })

    expect(game.dispatch({ type: 'use-item', itemId: 'reset' })).toEqual({ ok: false, reason: 'needs-allocation' })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'needs-allocation' })

    expect(game.snapshot().inventory.pack.map(({ quantity }) => quantity)).toEqual([1])
    expect(game.snapshot().character).toMatchObject({ attributes: veteran.attributes, unspentPoints: 5 })
    expect(game.drainEvents()).toEqual([])
  })
})

describe('重置屬性：確認', () => {
  it('屬性 = 職業基礎值 + 建角分配 + 其餘分配；沒分完的留成未分配點數，已用精華顆數不變，消耗一個道具並發出存檔事件', () => {
    const game = resetGame()

    expect(game.dispatch({ type: 'reset-attributes', creation, extra })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({
      attributes: { str: 18, dex: 10, con: 12, int: 12, spi: 10 },
      unspentPoints: 3,
      essenceUsed: 2,
    })
    expect(game.snapshot().inventory.pack).toEqual([])
    expect(game.drainEvents()).toEqual([{ type: 'save-due' }])
  })

  it('HP、MP 夾到新上限以內：體質 20→12 後 35 級 HP 上限 450、精神 20→10 後 MP 上限 136', () => {
    const game = resetGame()

    game.dispatch({ type: 'reset-attributes', creation, extra })

    expect(game.snapshot().character).toMatchObject({ hp: 450, mp: 136, derived: { hpMax: 450, mpMax: 136 } })
  })

  it('其餘點數全部分完時沒有剩餘；背包有兩個道具只用掉一個', () => {
    const game = resetGame(veteran, [{ itemId: 'reset', quantity: 2 }])

    const spendAll = { str: 7, dex: 0, con: 0, int: 6, spi: 0 }
    expect(game.dispatch({ type: 'reset-attributes', creation, extra: spendAll })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ unspentPoints: 0, attributes: { str: 19, int: 14 } })
    expect(game.snapshot().inventory.pack.map(({ quantity }) => quantity)).toEqual([1])
  })

  it('其餘點數可以讓單項屬性超過建角上限（只受硬上限 35）：力量 8 + 建角 4 + 其餘 23 = 35', () => {
    const game = resetGame({ ...veteran, highestLevel: 60 })

    expect(game.dispatch({ type: 'reset-attributes', creation, extra: { str: 23, dex: 0, con: 0, int: 0, spi: 0 } })).toEqual({ ok: true })

    expect(game.snapshot().character?.attributes.str).toBe(35)
  })

  it('重置後存出再讀入，角色與背包都不變', () => {
    const game = resetGame()
    game.dispatch({ type: 'reset-attributes', creation, extra })

    const saved = game.save(savedAt) as SaveData
    const parsed = parseSaveText(serializeSave(saved), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(saved.character).toMatchObject({ attributes: { str: 18, dex: 10, con: 12, int: 12, spi: 10 }, unspentPoints: 3, essenceUsed: 2 })
    expect(loaded.snapshot().character).toEqual(game.snapshot().character)
    expect(loaded.snapshot().inventory.pack).toEqual([])
  })
})

describe('重置屬性：被拒絕時道具不消耗、角色不變', () => {
  const rejected = (command: { creation: Attributes; extra: Attributes }, reason: string, character: Partial<SaveData['character']> = veteran) => {
    const game = resetGame(character)
    const before = game.snapshot().character

    expect(game.dispatch({ type: 'reset-attributes', ...command })).toEqual({ ok: false, reason })

    expect(game.snapshot().character).toEqual(before)
    expect(game.snapshot().inventory.pack.map(({ quantity }) => quantity)).toEqual([1])
    expect(game.drainEvents()).toEqual([])
  }

  it('背包沒有重置道具：item-not-found', () => {
    const game = resetGame(veteran, [])

    expect(game.dispatch({ type: 'reset-attributes', creation, extra })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.snapshot().character).toMatchObject({ attributes: veteran.attributes })
  })

  it('建角池沒分完或分過頭：points-sum-mismatch', () => {
    rejected({ creation: { ...creation, str: 3 }, extra }, 'points-sum-mismatch')
    rejected({ creation: { ...creation, str: 5 }, extra }, 'points-sum-mismatch')
  })

  it('建角池的單項分配加基礎值超過建角上限：精神 8 + 3 = 11 > 10、敏捷 8 + 9 = 17 > 16', () => {
    rejected({ creation: { str: 4, dex: 2, con: 3, int: 0, spi: 3 }, extra }, 'attribute-over-cap')
    rejected({ creation: { str: 1, dex: 9, con: 2, int: 0, spi: 0 }, extra }, 'attribute-over-cap')
  })

  it('其餘點數的分配總和超過其餘池（13）：insufficient-points', () => {
    rejected({ creation, extra: { str: 7, dex: 0, con: 0, int: 7, spi: 0 } }, 'insufficient-points')
  })

  it('任何屬性超過硬上限 35：over-attribute-cap', () => {
    rejected({ creation, extra: { str: 24, dex: 0, con: 0, int: 0, spi: 0 } }, 'over-attribute-cap', { ...veteran, highestLevel: 60 })
  })

  it('分配值不是非負整數：invalid-points', () => {
    rejected({ creation, extra: { ...extra, str: -1 } }, 'invalid-points')
    rejected({ creation, extra: { ...extra, str: 1.5 } }, 'invalid-points')
    rejected({ creation: { ...creation, str: 4.5, dex: 1.5 }, extra }, 'invalid-points')
  })
})

describe('屬性重置道具的購買價', () => {
  const merchant: NpcDef = { id: 'shop', role: 'merchant', name: '商人', at: { x: 3, y: 0 }, stock: [{ itemId: 'reset', price: [{ fromLevel: 1, price: 110 }, { fromLevel: 6, price: 160 }] }, { itemId: 'potion', price: 5 }] }
  const shop = parseMap(['............'], { x: 2, y: 0 }, [], { npcs: [merchant] })
  const priceOf = (game: ReturnType<typeof createGameWithInventory>, itemId: string) => game.snapshot().npcs[0]?.stock.find(({ item }) => item.id === itemId)?.price

  it('價格依最高等級查階梯表（降級不降價）；快照顯示當下價格，其他商品不受影響', () => {
    const game = createGameWithInventory(shop, { gold: 1000, pack: [], ...bare }, { items, character: { level: 2, highestLevel: 40 } })

    expect(priceOf(game, 'reset')).toBe(160)
    expect(priceOf(game, 'potion')).toBe(5)
  })

  it('段邊界：最高等級 5 付 110、6 付 160；1 級角色付 110', () => {
    const at = (highestLevel: number) => priceOf(createGameWithInventory(shop, { gold: 1000, pack: [], ...bare }, { items, character: { level: 1, highestLevel } }), 'reset')

    expect([at(1), at(5), at(6)]).toEqual([110, 110, 160])
  })

  it('一次買多個每個同價：買 3 個花 480；金幣不足 160 被拒', () => {
    const game = createGameWithInventory(shop, { gold: 500, pack: [], ...bare }, { items, character: { level: 35, highestLevel: 40 } })

    expect(game.dispatch({ type: 'buy', itemId: 'reset', quantity: 3 })).toEqual({ ok: true })
    expect(game.snapshot().inventory).toMatchObject({ gold: 20, pack: [{ item: { id: 'reset' }, quantity: 3 }] })
    expect(game.drainEvents()).toContainEqual({ type: 'transaction', action: 'buy', itemId: 'reset', name: '屬性重置道具', rarity: 'uncommon', enhancement: 0, quantity: 3, gold: 480 })
    expect(game.dispatch({ type: 'buy', itemId: 'reset' })).toEqual({ ok: false, reason: 'insufficient-gold' })
  })
})

it('試玩重置及升點即時改變負重，讀回原版 v8 存檔保留物品', () => {
  const source = resetGame(veteran, [scroll, { itemId: 'shell', quantity: 315 }])
  const save = source.save(savedAt)!
  const options = { world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items, skills: testSkills, classes: withExpeditionCapacity(testClasses), ...gearData }
  const game = createGame({ ...options, save })
  expect(game.snapshot().inventory).toMatchObject({ weight: 316, capacity: 680, load: 'normal' })
  expect(game.dispatch({ type: 'reset-attributes', creation, extra })).toEqual({ ok: true })
  expect(game.snapshot().inventory).toMatchObject({ weight: 315, capacity: 620, load: 'heavy' })
  expect(game.dispatch({ type: 'allocate-points', points: { con: 1 } })).toEqual({ ok: true })
  expect(game.snapshot().inventory.capacity).toBe(620)
  expect(game.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: true })
  expect(game.snapshot().inventory).toMatchObject({ weight: 315, capacity: 632, load: 'normal' })
  const updated = game.save(savedAt)!
  expect(updated.inventory).not.toHaveProperty('expeditionCarry')
  expect(updated.inventory).not.toHaveProperty('capacity')
  expect(createGame({ ...options, save: updated }).snapshot().inventory).toEqual(game.snapshot().inventory)
})
