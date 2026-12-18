import { withExpeditionCapacity } from '../adventure'
import { expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { collectUntil, createGameWithInventory, gameOptionsOf, monsterKind, noGear, testItems } from './test-support'

const map = parseMap(['.....'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
const options = {
  random: () => 0.1,
  items: { ...testItems, sword: { ...testItems.sword, weight: 18 } },
  monsterKinds: { dummy: monsterKind({ maxHp: 1, loot: {
    entries: [{ itemId: 'sword' }, { itemId: 'shell' }],
    gold: { min: 5, max: 5, chance: 1 },
  } }) },
}
const settings = { ...gameOptionsOf(map, options), autoCollectLoot: true }
function kill(gold = 0) {
  const inventory = { ...noGear, gold, pack: [{ itemId: 'shell', quantity: 72 }] }
  const save = createGameWithInventory(map, inventory, options).save(new Date())!
  const game = createGame({ ...settings, save })
  game.dispatch({ type: 'attack', monsterId: 1 })
  const events = collectUntil(game, batch => batch.some(event => event.type === 'killed'))
  return { game, events }
}

it('80% 可攻擊，首件剛好滿載，第二件留地，金幣仍入袋', () => {
  const { game, events } = kill()
  expect(game.snapshot().inventory).toMatchObject({ weight: 90, load: 'full', gold: 5 })
  expect(events.filter(e => e.type === 'loot-bagged' || e.type === 'loot-dropped')).toMatchObject([
    { type: 'loot-bagged', loot: { itemId: 'sword' }, x: 1, y: 0 },
    { type: 'loot-dropped', groundItemId: 1, reason: 'overweight', loot: { itemId: 'shell' } },
    { type: 'loot-bagged', loot: { amount: 5 } },
  ])
})

it('金幣剛好封頂可入袋，超過則全數保留，手撿也不截斷', () => {
  expect(kill(1_999_999_995).game.snapshot().inventory.gold).toBe(2_000_000_000)
  const { game, events } = kill(1_999_999_996)
  expect(game.snapshot().inventory.gold).toBe(1_999_999_996)
  expect(events).toContainEqual(expect.objectContaining({ type: 'loot-dropped', reason: 'gold-cap', groundItemId: 2 }))
  const before = game.snapshot().groundItems
  expect(before[1].loot).toEqual({ kind: 'gold', amount: 5 })
  game.dispatch({ type: 'pick-up', groundItemId: 2 })
  const retry = collectUntil(game, batch => batch.some(e => e.type === 'pickup-refused'))
  expect(retry).toContainEqual(expect.objectContaining({ type: 'pickup-refused', reason: 'gold-cap' }))
  expect(game.snapshot().groundItems).toEqual(before)
  expect(game.snapshot().inventory.gold).toBe(1_999_999_996)
})

it('溢出存讀只保留剩餘時間，減重後重撿一次，玩家丟棄的仍在地上', () => {
  const { game } = kill()
  game.advance(2000)
  const restored = createGame({ ...settings, save: game.save(new Date())! })
  expect(restored.snapshot().groundItems).toMatchObject([{ id: 1, expiresAt: 58000, loot: { itemId: 'shell', quantity: 1 } }])
  restored.dispatch({ type: 'drop', itemId: 'shell', quantity: 4 })
  restored.dispatch({ type: 'pick-up', groundItemId: 1 })
  restored.advance(1000)
  expect(restored.drainEvents().filter(e => e.type === 'picked-up')).toHaveLength(1)
  expect(restored.snapshot().groundItems).toMatchObject([{ id: 2, loot: { itemId: 'shell', quantity: 4 } }])
  expect(restored.snapshot().inventory.weight).toBe(87)
})

it('小數箭重整疊收取，超出 0.1 整疊留地，後續掉落仍結算', () => {
  const inventory = { ...noGear, gold: 0, pack: [{ itemId: 'shell', quantity: 71 }, { itemId: 'arrow', quantity: 9 }] }
  const save = createGameWithInventory(map, inventory, options).save(new Date())!
  const loot = { entries: [{ itemId: 'arrow', quantity: 182 }, { itemId: 'arrow', quantity: 181 }] }
  const game = createGame({ ...settings, save, monsterKinds: { dummy: monsterKind({ maxHp: 1, loot }) } })
  game.dispatch({ type: 'attack', monsterId: 1 })
  collectUntil(game, batch => batch.some(e => e.type === 'killed'))
  expect(game.snapshot().groundItems).toMatchObject([{ loot: { itemId: 'arrow', quantity: 182 } }])
  expect(game.snapshot().inventory).toMatchObject({ weight: 90, load: 'full' })
})

it('試玩上限 596 時，含小數箭重的 50%、83%、100% 邊界', () => {
  for (const [quantity, load] of [[2979, 'normal'], [2980, 'heavy'], [4946, 'heavy'], [4947, 'overloaded'], [5960, 'full']] as const) {
    const inventory = { ...noGear, gold: 0, pack: [{ itemId: 'arrow', quantity }] }
    const game = createGameWithInventory(map, inventory, { ...options, classes: withExpeditionCapacity(settings.classes) })
    expect(game.snapshot().inventory).toMatchObject({ capacity: 596, expeditionCarry: true, load })
  }
})
