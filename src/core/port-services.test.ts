import { expect, it } from 'vitest'
import { deathRules } from '../data/death'
import { hireEntries, mercenaryKinds } from '../data/mercenaries'
import { atonePrices, priceAt, resetPrices } from '../data/prices'
import { world } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { createBalanceGame } from './balance-game'
import { mulberry32 } from './random'

it('引燈港商人供應高階補給、回城、箭矢、重置及強化卷軸', () => {
  const merchant = world.maps.port?.npcs.find(npc => npc.role === 'merchant')
  expect(merchant?.stock.map(entry => entry.itemId)).toEqual(expect.arrayContaining([
    'superior-hp-potion', 'superior-mp-potion', 'return-scroll', 'ash-arrow',
    'attribute-reset', 'weapon-enhance-scroll', 'armor-enhance-scroll',
  ]))
})

function atPort(x: number, y: number, level: number) {
  const save = zoneFixture('warden', 'shoal')
  return createBalanceGame(mulberry32(1), {
    ...save,
    player: { mapId: 'port', x, y },
    character: { ...save.character, level, highestLevel: level },
    inventory: { ...save.inventory, gold: 3_000_000, pack: [] },
  })
}

it.each([
  [50, 1_620_000, 81_000, 0.055],
  [55, 1_890_000, 94_500, 0.044],
  [60, 2_229_000, 111_450, 0.035],
  [65, 2_680_000, 134_000, 0.03],
] as const)('%i 級起引燈港重置、贖罪與經驗復原適用新價', (level, reset, atone, recovery) => {
  expect(priceAt(resetPrices, level)).toBe(reset)
  expect(priceAt(atonePrices, level)).toBe(atone)
  expect(priceAt(deathRules.recovery.pricePerExp, level)).toBe(recovery)
  const shop = atPort(8, 7, level)
  expect(shop.dispatch({ type: 'buy', itemId: 'attribute-reset' })).toEqual({ ok: true })
  expect(shop.snapshot().inventory.gold).toBe(3_000_000 - reset)
  const priest = atPort(9, 15, level)
  expect(priest.dispatch({ type: 'atone' })).toEqual({ ok: true })
  expect(priest.snapshot().inventory.gold).toBe(3_000_000 - atone)
})

it.each([
  ['port-pike', 465_000, 94, 3.1],
  ['port-arbalist', 495_000, 64, 3.5],
] as const)('引燈港招募官提供一小時的 %s 契約', (entryId, price, attack, moveSpeed) => {
  expect(mercenaryKinds['merc-' + entryId]).toMatchObject({ attack, moveSpeed })
  expect(hireEntries[entryId]?.price).toBe(price)
  const game = atPort(14, 16, 50)
  expect(game.dispatch({ type: 'hire', entryId })).toEqual({ ok: true })
  expect(game.snapshot().inventory.gold).toBe(3_000_000 - price)
  expect(game.snapshot().companions[0]).toMatchObject({ hireId: entryId, remainingMs: 3_600_000 })
})

it('在港買回城卷軸後可存領，並從傳送師返回爐火鎮', () => {
  const game = atPort(8, 7, 50)
  const itemId = 'return-scroll'
  expect(game.dispatch({ type: 'buy', itemId })).toEqual({ ok: true })
  game.dispatch({ type: 'move', to: { x: 6, y: 10 } })
  game.advance(5000)
  expect(game.dispatch({ type: 'deposit', itemId })).toEqual({ ok: true })
  expect(game.snapshot().inventory.pack).toHaveLength(0)
  expect(game.dispatch({ type: 'withdraw', itemId })).toEqual({ ok: true })
  expect(game.snapshot().inventory.pack[0]?.item.id).toBe(itemId)
  game.dispatch({ type: 'move', to: { x: 16, y: 7 } })
  game.advance(10000)
  expect(game.dispatch({ type: 'teleport', source: 'teleporter', settlementId: 'ember-hearth' })).toEqual({ ok: true })
  expect(game.snapshot().mapId).toBe('town')
})

it('槍衛只在近身三格內警戒與追擊', () => {
  expect(mercenaryKinds['merc-port-pike']).toMatchObject({ defense: 26, attackIntervalMs: 1650, sightRange: 3, leashRange: 3 })
})
