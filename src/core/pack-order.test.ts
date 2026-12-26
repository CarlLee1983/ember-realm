import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { createGame, type Game } from './game'
import { createGameWithInventory, createTestGame, gearData, saveGear, singleMapWorld, testClasses, testItems, testSkills, wearing } from './test-support'
import { parseSave } from './save'

const map = () => parseMap(['..........'], { x: 0, y: 0 })
const packOf = (game: Game) => game.snapshot().inventory.pack.map(({ item, quantity }) => `${item.id}+${item.enhancement}x${quantity}`)
const ref = (itemId: string, nth = 0, enhancement = 0) => ({ itemId, enhancement, nth })

const start = () => createGameWithInventory(map(), {
  gold: 0,
  pack: [{ itemId: 'potion', quantity: 3 }, { itemId: 'sword', quantity: 1 }, { itemId: 'shell', quantity: 2 }, { itemId: 'sword', quantity: 1, enhancement: 2 }, { itemId: 'sword', quantity: 1 }],
  ...wearing({}),
})
const initial = ['potion+0x3', 'sword+0x1', 'shell+0x2', 'sword+2x1', 'sword+0x1']

describe('背包排序', () => {
  it('往前移：移到目標那一格的位置，其餘依序遞補，發出 save-due', () => {
    const game = start()
    expect(game.dispatch({ type: 'move-item', item: ref('shell'), to: ref('potion') })).toEqual({ ok: true })
    expect(packOf(game)).toEqual(['shell+0x2', 'potion+0x3', 'sword+0x1', 'sword+2x1', 'sword+0x1'])
    expect(game.drainEvents()).toEqual([{ type: 'save-due' }])
  })

  it('往後移：停在目標原本的位置；沒有目標就移到最後', () => {
    const game = start()
    game.dispatch({ type: 'move-item', item: ref('potion'), to: ref('shell') })
    expect(packOf(game)).toEqual(['sword+0x1', 'shell+0x2', 'potion+0x3', 'sword+2x1', 'sword+0x1'])
    game.dispatch({ type: 'move-item', item: ref('sword'), to: null })
    expect(packOf(game)).toEqual(['shell+0x2', 'potion+0x3', 'sword+2x1', 'sword+0x1', 'sword+0x1'])
  })

  it('同名不同階、同名多件各自指到正確的那一件', () => {
    const game = start()
    game.dispatch({ type: 'move-item', item: ref('sword', 0, 2), to: ref('potion') })
    expect(packOf(game)).toEqual(['sword+2x1', 'potion+0x3', 'sword+0x1', 'shell+0x2', 'sword+0x1'])
    game.dispatch({ type: 'move-item', item: ref('sword', 1), to: ref('potion') })
    expect(packOf(game)).toEqual(['sword+2x1', 'sword+0x1', 'potion+0x3', 'sword+0x1', 'shell+0x2'])
  })

  it('同名限時道具依第幾件移動，剩餘時間跟著走', () => {
    const game = createGameWithInventory(map(), { gold: 0, pack: [{ itemId: 'waystone', quantity: 1, remainingMs: 10_000 }, { itemId: 'shell', quantity: 1 }, { itemId: 'waystone', quantity: 1, remainingMs: 50_000 }], ...wearing({}) })
    game.dispatch({ type: 'move-item', item: ref('waystone', 1), to: ref('waystone') })
    expect(game.snapshot().inventory.pack.map(entry => [entry.item.id, entry.remainingMs])).toEqual([['waystone', 50_000], ['waystone', 10_000], ['shell', null]])
  })

  it('指不到的道具或目標：拒絕、順序不變、不發事件；還沒建角也拒絕', () => {
    const game = start()
    for (const command of [
      { item: ref('vest'), to: null },
      { item: ref('sword', 2), to: null },
      { item: ref('sword', -1), to: null },
      { item: ref('sword', 0.5), to: null },
      { item: ref('sword', 0, 1), to: null },
      { item: ref('potion'), to: ref('vest') },
      { item: ref('potion'), to: ref('shell', 1) },
    ]) expect(game.dispatch({ type: 'move-item', ...command })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(packOf(game)).toEqual(initial)
    expect(game.drainEvents()).toEqual([])
    expect(createTestGame(map()).dispatch({ type: 'move-item', item: ref('potion'), to: null })).toEqual({ ok: false, reason: 'no-character' })
  })

  it('撿到、用掉、丟掉別的道具後，手動排好的順序不變', () => {
    const game = start()
    game.dispatch({ type: 'move-item', item: ref('shell'), to: ref('potion') })
    game.dispatch({ type: 'drop', itemId: 'potion' })
    game.dispatch({ type: 'drop', itemId: 'sword', enhancement: 2 })
    expect(packOf(game)).toEqual(['shell+0x2', 'potion+0x2', 'sword+0x1', 'sword+0x1'])
    const ground = game.snapshot().groundItems.find(item => item.loot.kind === 'item' && item.loot.itemId === 'potion')
    game.dispatch({ type: 'pick-up', groundItemId: ground!.id })
    game.advance(200)
    expect(packOf(game)).toEqual(['shell+0x2', 'potion+0x3', 'sword+0x1', 'sword+0x1'])
  })

  it('排好的順序存出再讀入仍相同', () => {
    const game = start()
    game.dispatch({ type: 'move-item', item: ref('sword', 0, 2), to: ref('potion') })
    const parsed = parseSave(JSON.parse(JSON.stringify(game.save(new Date('2026-12-25T00:00:00Z')))), testClasses, saveGear)
    if (!parsed.ok) throw new Error(parsed.detail)
    const restored = createGame({ world: singleMapWorld(map()), random: () => 0.5, monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })
    expect(packOf(restored)).toEqual(['sword+2x1', 'potion+0x3', 'sword+0x1', 'shell+0x2', 'sword+0x1'])
  })
})
