import { expect, it } from 'vitest'
import { parseMap } from './map'
import { cast } from './test-companions'
import { createFormGame, transform } from './test-forms'
import { createGameWithInventory, createTestGame, wearing } from './test-support'

const town = parseMap(['....'], { x: 0, y: 0 }, [], {
  npcs: [{ id: 'shop', name: '商人', role: 'merchant', at: { x: 1, y: 0 }, stock: [{ itemId: 'blade', price: 90 }] }],
})

it('未購買就能對照已強化的武器，預覽不改背包、金錢或事件，數值與買入後實際換裝一致', () => {
  const game = createGameWithInventory(town, { gold: 100, pack: [], ...wearing({ weapon: { itemId: 'sword', enhancement: 3 }, body: 'vest' }) })
  const before = game.snapshot()
  game.drainEvents()
  const preview = { ...game }.previewEquipment('blade')
  expect(preview).toMatchObject({ slot: 'weapon', index: 0, reason: null, current: { id: 'sword', enhancement: 3 } })
  expect(preview?.current).toEqual(before.inventory.equipment.weapon?.[0])
  expect(game.snapshot()).toEqual(before)
  expect(game.drainEvents()).toEqual([])
  expect(game.dispatch({ type: 'buy', itemId: 'blade' })).toEqual({ ok: true })
  expect(game.dispatch({ type: 'equip', itemId: 'blade', slot: 'weapon' })).toEqual({ ok: true })
  expect(preview?.stats).toEqual(game.snapshot().character?.derived)
})

it.each([
  ['heirloom', 'class-not-allowed', wearing({})],
  ['helm', 'level-too-low', wearing({})],
  ['greatsword', 'offhand-occupied', wearing({ offhand: 'buckler' })],
  ['buckler', 'offhand-occupied', wearing({ weapon: 'greatsword' })],
] as const)('%s 不能穿時回傳原因，不顯示錯誤的換裝數值', (itemId, reason, worn) => {
  const game = createGameWithInventory(town, { gold: 0, pack: [], ...worn })
  expect(game.previewEquipment(itemId)).toMatchObject({ reason, stats: null })
})

it('彈藥另列目前箭種，不顯示一般裝備試算', () => {
  const game = createGameWithInventory(town, { gold: 0, pack: [], ...wearing({}, { itemId: 'arrow', quantity: 5 }) })
  expect(game.previewEquipment('arrow')).toMatchObject({ index: 0, current: { id: 'arrow' }, reason: null, stats: null })
})

it('未建角、未知商品、消耗品都沒有試穿預覽', () => {
  expect(createTestGame(town).previewEquipment('blade')).toBeNull()
  const game = createGameWithInventory(town, { gold: 0, pack: [], ...wearing({}) })
  expect(game.previewEquipment('unknown')).toBeNull()
  expect(game.previewEquipment('potion')).toBeNull()
})

it('戒指優先填入空格，滿格後替換第一枚', () => {
  const game = createGameWithInventory(town, { gold: 0, pack: [{ itemId: 'ringB', quantity: 1 }, { itemId: 'ringB', quantity: 1 }], ...wearing({ ring: ['ringA', null] }) })
  const preview = game.previewEquipment('ringB')
  expect(preview).toMatchObject({ slot: 'ring', index: 1, current: null })
  expect(game.dispatch({ type: 'equip', itemId: 'ringB', slot: 'ring' })).toEqual({ ok: true })
  expect(preview?.stats).toEqual(game.snapshot().character?.derived)
  const replacement = game.previewEquipment('ringB')
  expect(replacement).toMatchObject({ index: 0, current: { id: 'ringA' } })
  expect(game.dispatch({ type: 'equip', itemId: 'ringB', slot: 'ring' })).toEqual({ ok: true })
  expect(replacement?.stats).toEqual(game.snapshot().character?.derived)
  expect(game.dispatch({ type: 'unequip', slot: 'ring' })).toEqual({ ok: true })
  expect(game.snapshot().inventory.equipment.ring).toMatchObject([null, { id: 'ringB' }])
})

it('裝備欄位名稱與物件屬性同名時仍回報欄位不符', () => {
  const game = createGameWithInventory(town, { gold: 0, pack: [{ itemId: 'ringB', quantity: 1 }], ...wearing({}) })
  for (const slot of ['constructor', '__proto__', 'toString']) {
    expect(game.dispatch({ type: 'equip', itemId: 'ringB', slot })).toEqual({ ok: false, reason: 'slot-mismatch' })
  }
})

it('變身與激勵共用加成，激勵到期後重新試算', () => {
  const game = createFormGame(town, {}, { pack: [{ itemId: 'scrollOne', quantity: 1 }, { itemId: 'blade', quantity: 1 }] })
  expect(cast(game, 'rally')).toEqual({ ok: true })
  expect(transform(game, 'scrollOne', 'beast')).toEqual({ ok: true })
  const boosted = game.previewEquipment('blade')?.stats
  expect(game.dispatch({ type: 'equip', itemId: 'blade', slot: 'weapon' })).toEqual({ ok: true })
  expect(boosted).toEqual(game.snapshot().character?.derived)
  game.advance(3100)
  const expired = game.previewEquipment('blade')?.stats
  expect(expired).toEqual(game.snapshot().character?.derived)
  expect(boosted?.meleeDamage).toBe(40)
  expect(expired?.meleeDamage).toBe(28)
})

it('增益已到減傷上限，試穿護符時仍維持上限', () => {
  const game = createGameWithInventory(town, { gold: 0, pack: [], ...wearing({}) }, { learned: ['bulwark'] })
  expect(cast(game, 'bulwark')).toEqual({ ok: true })
  expect(game.previewEquipment('charm')?.stats?.damageReduction).toBe(50)
})
