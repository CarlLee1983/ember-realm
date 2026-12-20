import { expect, it } from 'vitest'
import { recipes } from '../data/smith'
import { classes } from '../data/classes'
import { skills } from '../data/skills'
import { items } from '../data/items'
import { countMaterial, previewCraft } from './smith'
import { createGame } from './game'
import { parseMap, type NpcDef } from './map'
import { createGameWithInventory, createTestGame, gameOptionsOf, noGear, wearing, type InventoryFixture } from './test-support'

const smith = 'hearth-smith'
const craft = { type: 'craft', npcId: smith, recipeId: 'veil-fang' } as const
const shell = (quantity: number) => ({ itemId: 'ash-shell', quantity })
const dust = (quantity: number) => ({ itemId: 'moth-dust', quantity })
const savedAt = new Date('2026-12-18T00:00:00Z')

function workshop(npcId = smith) {
  const merchant: NpcDef = { id: npcId, role: 'merchant', name: '鍛刃師', at: { x: 1, y: 0 }, stock: [] }
  return parseMap(['......', '......'], { x: 2, y: 0 }, [], { npcs: [merchant] })
}

function start(inventory: Partial<InventoryFixture> = {}, npcId = smith) {
  return createGameWithInventory(workshop(npcId), { ...noGear, gold: 20, pack: [shell(4), dust(2)], ...inventory }, { items, classes, skills })
}

it('出城打到的甲殼與鱗粉能整疊帶回來，製作只扣配方指定數量', () => {
  const game = start({ pack: [shell(103), dust(36)] })
  expect(game.snapshot().inventory.weight).toBe(58.7)
  expect(game.dispatch(craft)).toEqual({ ok: true })
  expect(game.save(savedAt)?.inventory.pack).toMatchObject([
    shell(100), dust(34), { itemId: 'veil-fang', quantity: 1 },
  ])
  expect(game.snapshot().inventory.weight).toBe(59.8)
})

it('一級也能委託，扣一次工錢與材料，留下多餘甲殼與一把未強化的短刃，通知交易與存檔', () => {
  const game = start()
  expect(game.dispatch(craft)).toEqual({ ok: true })
  expect(game.save(savedAt)?.inventory).toMatchObject({
    gold: 0, pack: [{ ...shell(1), enhancement: 0 }, { itemId: 'veil-fang', enhancement: 0, quantity: 1 }],
  })
  expect(game.drainEvents()).toEqual([
    { type: 'transaction', action: 'craft', itemId: 'veil-fang', name: '蛾翼短刃', enhancement: 0, rarity: 'rare', quantity: 1, gold: 20 },
    { type: 'save-due' },
  ])
})

it('剛好滿載時先扣甲殼再計護胸，預覽與交付都包含原有負重；多一支箭就不扣錢扣料', () => {
  const capacity = start().snapshot().inventory.capacity
  const vest = { ...craft, recipeId: 'carapace-vest' }
  // 短刃重 3，十支箭重 1，製作時用掉重 2 的四份甲殼，再放入重 6 的護胸。
  const loaded = (quantity: number) => start({
    ...wearing({ weapon: 'veil-fang' }, { itemId: 'ash-arrow', quantity }),
    pack: [shell((capacity - 8) * 2)],
  })
  const full = loaded(10)
  const before = full.snapshot().inventory
  expect(previewCraft(before, vest.recipeId)).toEqual({ ok: true, weight: capacity })
  expect(full.dispatch(vest)).toEqual({ ok: true })
  expect(full.snapshot().inventory.weight).toBe(capacity)

  const heavy = loaded(11)
  const inventory = heavy.snapshot().inventory
  const refused = { ok: false, reason: 'overweight' }
  expect(previewCraft(inventory, vest.recipeId)).toEqual(refused)
  expect(heavy.dispatch(vest)).toEqual(refused)
  expect(heavy.snapshot().inventory).toEqual(inventory)
  expect(heavy.drainEvents()).toEqual([])
})

const track = (recipeId: string | null) => ({ type: 'track-recipe', recipeId } as const)

it('不在工坊也能改選或取消追蹤一件，拒絕假配方且失敗保持原選擇', () => {
  const game = start({}, 'merchant')
  expect(game.dispatch(track('carapace-vest'))).toEqual({ ok: true })
  expect(game.dispatch(track(craft.recipeId))).toEqual({ ok: true })
  expect(game.dispatch(track('__proto__'))).toEqual({ ok: false, reason: 'unknown-recipe' })
  expect(game.dispatch(craft)).toEqual({ ok: false, reason: 'out-of-reach' })
  expect(game.snapshot().trackedRecipeId).toBe(craft.recipeId)
  expect(game.dispatch(track(null))).toEqual({ ok: true })
  expect(game.snapshot().trackedRecipeId).toBeUndefined()
  expect(game.drainEvents()).toEqual(Array.from({ length: 3 }, () => ({ type: 'save-due' })))
})

it('委託其他成品保留追蹤，完成追蹤品才自動取消', () => {
  const game = start({ gold: 40, pack: [shell(7), dust(2)] })
  expect(game.dispatch(track(craft.recipeId))).toEqual({ ok: true })
  expect(game.dispatch({ ...craft, recipeId: 'carapace-vest' })).toEqual({ ok: true })
  expect(game.snapshot().trackedRecipeId).toBe(craft.recipeId)
  expect(game.dispatch(craft)).toEqual({ ok: true })
  expect(game.snapshot().trackedRecipeId).toBeUndefined()
})

it('只計入背包內一般、未綁定、無時限、未強化的同種材料', () => {
  const [ash, moth] = start().snapshot().inventory.pack
  const split = { ...ash, quantity: 1 }
  expect(countMaterial([ash, moth, split,
    { ...ash, remainingMs: 0 },
    { ...ash, item: { ...ash.item, bound: true } },
    { ...ash, item: { ...ash.item, quest: true } },
    { ...ash, item: { ...ash.item, enhancement: 1 } },
  ], 'ash-shell')).toBe(5)
})

it('存檔保留追蹤，能續舊紀錄，未知配方不還原，完成後再續不重複製作', () => {
  const game = start()
  expect(game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'item', itemId: 'green-potion' } })).toEqual({ ok: true })
  const save = game.save(savedAt)!
  const options = gameOptionsOf(workshop(), { items, skills, classes })
  delete save.resumeEffects
  expect(createGame({ ...options, save }).snapshot().trackedRecipeId).toBeUndefined()
  expect(game.dispatch(track(craft.recipeId))).toEqual({ ok: true })
  const resumed = createGame({ ...options, save: game.save(savedAt)! })
  expect(resumed.snapshot().trackedRecipeId).toBe(craft.recipeId)
  for (const trackedRecipeId of ['constructor', 'unlisted']) {
    const resumeEffects = { buffs: [], cooldowns: [], trackedRecipeId }
    expect(createGame({ ...options, save: { ...save, resumeEffects } }).snapshot().trackedRecipeId).toBeUndefined()
  }
  expect(resumed.dispatch(craft)).toEqual({ ok: true })
  const done = createGame({ ...options, save: resumed.save(savedAt)! })
  expect(done.snapshot().trackedRecipeId).toBeUndefined()
  expect(done.snapshot().inventory).toEqual(resumed.snapshot().inventory)
  expect(done.snapshot().hotbar[2]).toMatchObject({ kind: 'item', item: { id: 'green-potion' }, quantity: 0 })
  expect(done.drainEvents()).toEqual([])
})

it('追蹤後舊賣單不得侵占保留材料，整單拒絕；多的可賣，取消後才可售出餘數', () => {
  const game = start({ pack: [shell(5), dust(1)] })
  const spare = { ...shell(2), enhancement: 0, unitPrice: 1 }
  const batch = { type: 'sell-batch', npcId: smith, lines: [spare, { ...dust(1), enhancement: 0, unitPrice: 2 }] } as const
  expect(game.dispatch(track(craft.recipeId))).toEqual({ ok: true })
  game.drainEvents()
  const before = game.save(savedAt)
  const blocked = { ok: false, reason: 'material-reserved' }
  expect(game.dispatch(batch)).toEqual(blocked)
  expect(game.dispatch({ type: 'sell', ...shell(3) })).toEqual(blocked)
  expect(game.save(savedAt)).toEqual(before)
  expect(game.drainEvents()).toEqual([])
  expect(game.dispatch({ ...batch, lines: [spare] })).toEqual({ ok: true })
  expect(game.snapshot().inventory.gold).toBe(22)
  expect(game.dispatch({ type: 'sell', ...shell(1) })).toEqual(blocked)
  expect(game.dispatch(track(null))).toEqual({ ok: true })
  expect(game.dispatch(batch)).toEqual({ ok: true })
  expect(game.snapshot().inventory.gold).toBe(26)
})

it('沒有角色或生命值已歸零，不能追蹤或製作', () => {
  const absent = createTestGame(workshop(), { items, classes, skills })
  const invalid = createGameWithInventory(workshop(), { ...noGear, gold: 20, pack: [shell(3), dust(2)] }, { items, classes, skills, character: { hp: 0 } })
  for (const game of [absent, invalid]) {
    const before = game.snapshot().inventory
    expect(game.dispatch(craft)).toEqual({ ok: false, reason: 'no-character' })
    expect(game.dispatch(track(craft.recipeId))).toEqual({ ok: false, reason: 'no-character' })
    expect(game.snapshot().inventory).toEqual(before)
    expect(game.drainEvents()).toEqual([])
  }
})

it('拒絕其他商人、偽造身分、已經走遠或不存在的配方，沒有交易或存檔事件', () => {
  const game = start()
  const generic = start({}, 'merchant')
  expect(generic.dispatch({ ...craft, npcId: 'merchant' })).toEqual({ ok: false, reason: 'out-of-reach' })
  for (const npcId of ['ferry-chandler', 'constructor']) {
    expect(game.dispatch({ ...craft, npcId })).toEqual({ ok: false, reason: 'out-of-reach' })
  }
  for (const recipeId of ['toString', '__proto__', 'ash-shell']) {
    expect(game.dispatch({ ...craft, recipeId })).toEqual({ ok: false, reason: 'unknown-recipe' })
  }
  const before = game.snapshot().inventory
  expect(game.dispatch({ type: 'move', to: { x: 5, y: 0 } })).toEqual({ ok: true })
  game.advance(1800)
  expect(game.dispatch(craft)).toEqual({ ok: false, reason: 'out-of-reach' })
  expect(game.snapshot().inventory).toEqual(before)
  expect(game.drainEvents()).toEqual([])
})

it('缺第二種材料、工錢不足與連續送出失效的委託，預覽和核心都拒絕且沒有部分扣款', () => {
  const twice = start({ gold: 40 })
  expect(twice.dispatch(craft)).toEqual({ ok: true })
  twice.drainEvents()
  for (const [game, reason] of [
    [start({ pack: [shell(3), dust(1)] }), 'missing-materials'],
    [start({ gold: 19 }), 'insufficient-gold'],
    [twice, 'missing-materials'],
  ] as const) {
    const before = game.snapshot().inventory
    expect(previewCraft(before, craft.recipeId)).toEqual({ ok: false, reason })
    expect(game.dispatch(craft)).toEqual({ ok: false, reason })
    expect(game.snapshot().inventory).toEqual(before)
    expect(game.drainEvents()).toEqual([])
  }
})

it('四地工坊通用所有配方，包含等級與職業尚不適合穿戴的燼紋裝', () => {
  const smiths = [smith, 'ferry-chandler', 'keep-armorer', 'port-merchant']
  for (const [index, recipe] of recipes.entries()) {
    const npcId = smiths[index % smiths.length]
    const game = start({ gold: recipe.fee, pack: recipe.materials }, npcId)
    expect(previewCraft(game.snapshot().inventory, recipe.id).ok, recipe.id).toBe(true)
    expect(game.dispatch({ type: 'craft', recipeId: recipe.id, npcId }), recipe.id).toEqual({ ok: true })
    expect(game.save(savedAt)?.inventory.pack).toEqual([{ itemId: recipe.itemId, quantity: 1, enhancement: 0 }])
  }
})
