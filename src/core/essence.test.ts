import { describe, expect, it } from 'vitest'
import type { Items } from '../data/items'
import type { GameEvent } from './events'
import { createGame } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSave, parseSaveText, serializeSave, type SaveData } from './save'
import { createGameWithInventory, singleMapWorld, saveGear, testClasses, testItems, testSkills, gearData, noGear } from './test-support'

const items: Items = {
  ...testItems,
  essence: { name: '餘燼精華', kind: 'consumable', rarity: 'rare', weight: 1, price: 300, minLevel: 30, use: { kind: 'grant-points' } },
}

const map = parseMap(['..........'], { x: 0, y: 0 })
const bare = noGear
const savedAt = new Date('2026-12-15T00:00:00.000Z')

function essenceGame(character: Partial<SaveData['character']> = {}, quantity = 2) {
  const hotbar = [{ kind: 'item' as const, itemId: 'essence' }, null, null, null, null, null, null, null]
  return createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'essence', quantity }], ...bare }, { items, hotbar, character: { level: 30, highestLevel: 30, ...character } })
}

const packOf = (game: ReturnType<typeof essenceGame>) => game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, quantity])

describe('餘燼精華', () => {
  it('使用一顆：未分配點數與已用顆數各加 1、消耗一顆，發出道具使用、得到屬性點與存檔事件', () => {
    const game = essenceGame({ unspentPoints: 3, essenceUsed: 1 })

    expect(game.dispatch({ type: 'use-item', itemId: 'essence' })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ unspentPoints: 4, essenceUsed: 2, essenceLimit: 5 })
    expect(packOf(game)).toEqual([['essence', 1]])
    expect(game.drainEvents()).toEqual([
      { type: 'item-used', itemId: 'essence', name: '餘燼精華', rarity: 'rare', enhancement: 0, hp: 0, mp: 0, satiety: 0 },
      { type: 'points-gained', source: 'essence', points: 1 },
      { type: 'save-due' },
    ])
  })

  it('從快捷欄使用走同一條路', () => {
    const game = essenceGame()

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ unspentPoints: 1, essenceUsed: 1 })
    expect(game.drainEvents().map((event: GameEvent) => event.type)).toEqual(['item-used', 'points-gained', 'save-due'])
  })

  it('29 級使用被拒為 level-too-low，道具不消耗、點數不變、沒有事件', () => {
    const game = essenceGame({ level: 29, highestLevel: 29 })

    expect(game.dispatch({ type: 'use-item', itemId: 'essence' })).toEqual({ ok: false, reason: 'level-too-low' })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'level-too-low' })

    expect(game.snapshot().character).toMatchObject({ unspentPoints: 0, essenceUsed: 0 })
    expect(packOf(game)).toEqual([['essence', 2]])
    expect(game.drainEvents()).toEqual([])
  })

  it('已用 5 顆（上限）被拒為 essence-cap-reached，道具不消耗', () => {
    const game = essenceGame({ essenceUsed: 5 })

    expect(game.dispatch({ type: 'use-item', itemId: 'essence' })).toEqual({ ok: false, reason: 'essence-cap-reached' })

    expect(game.snapshot().character).toMatchObject({ unspentPoints: 0, essenceUsed: 5 })
    expect(packOf(game)).toEqual([['essence', 2]])
    expect(game.drainEvents()).toEqual([])
  })

  it('等級不足與已達上限同時成立時，先回報等級不足', () => {
    const game = essenceGame({ level: 10, highestLevel: 10, essenceUsed: 5 })

    expect(game.dispatch({ type: 'use-item', itemId: 'essence' })).toEqual({ ok: false, reason: 'level-too-low' })
  })

  it('使用後存出再讀入：已用顆數、未分配點數與背包都不變，讀回的遊戲還能接著用到上限', () => {
    const game = essenceGame({ essenceUsed: 3 }, 3)
    game.dispatch({ type: 'use-item', itemId: 'essence' })

    const saved = game.save(savedAt) as SaveData
    const parsed = parseSaveText(serializeSave(saved), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(saved.character).toMatchObject({ essenceUsed: 4, unspentPoints: 1 })
    expect(loaded.snapshot().character).toEqual(game.snapshot().character)
    expect(packOf(loaded)).toEqual([['essence', 2]])
    expect(loaded.dispatch({ type: 'use-item', itemId: 'essence' })).toEqual({ ok: true })
    expect(loaded.dispatch({ type: 'use-item', itemId: 'essence' })).toEqual({ ok: false, reason: 'essence-cap-reached' })
    expect(parseSave({ ...saved, character: { ...saved.character, essenceUsed: 6 } }, testClasses, saveGear)).toMatchObject({ ok: false, detail: 'character.essenceUsed' })
  })
})
