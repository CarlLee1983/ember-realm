import { describe, expect, it } from 'vitest'
import { previewSale, purchaseLimit, isSaleJunk, buyItem } from './shop'
import type { GameEvent } from './events'
import { parseMap, type NpcDef } from './map'
import { collectUntil, createGameWithInventory, createTestGame, type InventoryFixture, type TestGameOptions, testItems, noGear, wearing } from './test-support'

const merchant: NpcDef = {
  id: 'shop',
  role: 'merchant',
  name: '商人',
  at: { x: 3, y: 0 },
  stock: [
    { itemId: 'potion', price: 5 },
    { itemId: 'vest', price: 30 },
  ],
}
const keeper: NpcDef = { id: 'vault', role: 'storekeeper', name: '倉庫管理員', at: { x: 9, y: 0 } }
const guard: NpcDef = { id: 'watch', role: 'guard', name: '守衛', at: { x: 6, y: 2 }, line: '地城在東南方' }

const rows = ['............', '............', '............']
const bare = noGear
const entry = (itemId: string, quantity = 1) => ({ itemId, quantity })
const interacted = (events: readonly GameEvent[]) => events.some(event => event.type === 'npc-interacted')

/** 預設站在 (2, 0)：商人在 (3, 0) 旁邊，倉庫管理員（9, 0）與守衛（6, 2）都離得遠。 */
function townGame(inventory: Partial<InventoryFixture> = {}, options: TestGameOptions = {}, spawn = { x: 2, y: 0 }) {
  const map = parseMap(rows, spawn, [], { npcs: [merchant, keeper, guard] })
  return createGameWithInventory(map, { gold: 0, pack: [], ...bare, ...inventory }, options)
}

/** 站在 (8, 0)：倉庫管理員在隔壁。 */
const atVault = (inventory: Partial<InventoryFixture> = {}, options: TestGameOptions = {}) => townGame(inventory, options, { x: 8, y: 0 })

describe('和 NPC 互動', () => {
  it('走到商人旁邊就停下，發出 npc-interacted；NPC 佔著自己的格子', () => {
    const game = townGame({}, {}, { x: 0, y: 0 })

    expect(game.dispatch({ type: 'interact', npcId: 'shop' })).toEqual({ ok: true })
    expect(game.snapshot().player.interactTarget).toBe('shop')
    const events = collectUntil(game, interacted)

    expect(events.filter(event => event.type === 'npc-interacted')).toEqual([{ type: 'npc-interacted', npcId: 'shop', role: 'merchant' }])
    expect(game.snapshot().player).toMatchObject({ x: 2, y: 0, interactTarget: null })
  })

  it('已經站在旁邊時，下一個步長就發出事件', () => {
    const game = townGame()

    game.dispatch({ type: 'interact', npcId: 'vault' })
    expect(collectUntil(game, interacted).filter(event => event.type === 'npc-interacted')).toEqual([{ type: 'npc-interacted', npcId: 'vault', role: 'storekeeper' }])
    expect(game.snapshot().player.x).toBeGreaterThan(2)
  })

  it('點 NPC 所在的格子移動：停在它旁邊，不會踩上去', () => {
    const game = townGame({}, {}, { x: 0, y: 0 })

    game.dispatch({ type: 'move', to: { x: 3, y: 0 } })
    game.advance(3000)

    expect(game.snapshot().player).toMatchObject({ x: 2, y: 0, destination: null })
  })

  it('守衛：互動事件帶守衛身分，指引的文字在快照裡', () => {
    const game = townGame({}, {}, { x: 0, y: 2 })

    game.dispatch({ type: 'interact', npcId: 'watch' })
    const events = collectUntil(game, interacted)

    expect(events.filter(event => event.type === 'npc-interacted')).toEqual([{ type: 'npc-interacted', npcId: 'watch', role: 'guard' }])
    expect(game.snapshot().npcs.find(npc => npc.id === 'watch')).toMatchObject({ role: 'guard', name: '守衛', x: 6, y: 2, line: '地城在東南方', stock: [] })
  })

  it('路上改下移動指令就取消互動', () => {
    const game = townGame({}, {}, { x: 0, y: 0 })
    game.dispatch({ type: 'interact', npcId: 'vault' })
    game.advance(300)

    game.dispatch({ type: 'move', to: { x: 0, y: 2 } })

    expect(game.snapshot().player.interactTarget).toBeNull()
    expect(collectUntil(game, interacted, 5000).filter(event => event.type === 'npc-interacted')).toEqual([])
  })

  it('不存在的 NPC 與還沒建角都被拒', () => {
    expect(townGame().dispatch({ type: 'interact', npcId: 'nobody' })).toEqual({ ok: false, reason: 'npc-not-found' })
    const noCharacter = createTestGame(parseMap(rows, { x: 2, y: 0 }, [], { npcs: [merchant] }))
    expect(noCharacter.dispatch({ type: 'interact', npcId: 'shop' })).toEqual({ ok: false, reason: 'no-character' })
    expect(noCharacter.dispatch({ type: 'buy', itemId: 'potion' })).toEqual({ ok: false, reason: 'no-character' })
  })

  it('快照標出每位 NPC 是否在互動範圍內（相鄰）', () => {
    const game = townGame()

    expect(game.snapshot().npcs.map(({ id, inReach }) => ({ id, inReach }))).toEqual([
      { id: 'shop', inReach: true },
      { id: 'vault', inReach: false },
      { id: 'watch', inReach: false },
    ])

    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    game.advance(1000)
    expect(game.snapshot().npcs.find(npc => npc.id === 'shop')?.inReach).toBe(false)
  })
})

describe('商店：購買', () => {
  it('價目由地圖資料定義，快照帶道具資料與購買價', () => {
    const merchantSnapshot = townGame().snapshot().npcs.find(npc => npc.id === 'shop')

    expect(merchantSnapshot?.stock.map(({ item, price }) => ({ id: item.id, name: item.name, price }))).toEqual([
      { id: 'potion', name: '藥水', price: 5 },
      { id: 'vest', name: '背心', price: 30 },
    ])
  })

  it('金幣扣掉、道具進背包，發出交易事件與 save-due', () => {
    const game = townGame({ gold: 20 })

    expect(game.dispatch({ type: 'buy', itemId: 'potion', quantity: 2 })).toEqual({ ok: true })

    expect(game.snapshot().inventory).toMatchObject({ gold: 10, weight: 4, pack: [{ item: { id: 'potion' }, quantity: 2 }] })
    expect(game.drainEvents()).toEqual([{ type: 'transaction', action: 'buy', itemId: 'potion', name: '藥水', rarity: 'common', enhancement: 0, quantity: 2, gold: 10 }, { type: 'save-due' }])
  })

  it('數量省略就是 1；裝備買幾件佔幾格', () => {
    const game = townGame({ gold: 100 })

    game.dispatch({ type: 'buy', itemId: 'potion' })
    game.dispatch({ type: 'buy', itemId: 'vest', quantity: 2 })

    expect(game.snapshot().inventory).toMatchObject({ gold: 35, pack: [{ item: { id: 'potion' }, quantity: 1 }, { item: { id: 'vest' }, quantity: 1 }, { item: { id: 'vest' }, quantity: 1 }] })
  })

  it('金幣不足被拒，什麼都不變也不存檔', () => {
    const game = townGame({ gold: 9 })

    expect(game.dispatch({ type: 'buy', itemId: 'potion', quantity: 2 })).toEqual({ ok: false, reason: 'insufficient-gold' })

    expect(game.snapshot().inventory).toMatchObject({ gold: 9, pack: [] })
    expect(game.drainEvents()).toEqual([])
  })

  it('剛好夠買就成交', () => {
    const game = townGame({ gold: 10 })

    expect(game.dispatch({ type: 'buy', itemId: 'potion', quantity: 2 })).toEqual({ ok: true })
    expect(game.snapshot().inventory.gold).toBe(0)
  })

  it('商人不賣的東西、不正確的數量被拒', () => {
    const game = townGame({ gold: 100 })

    expect(game.dispatch({ type: 'buy', itemId: 'sword' })).toEqual({ ok: false, reason: 'not-for-sale' })
    expect(game.dispatch({ type: 'buy', itemId: 'potion', quantity: 0 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch({ type: 'buy', itemId: 'potion', quantity: 1.5 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.snapshot().inventory).toMatchObject({ gold: 100, pack: [] })
  })

  it('買下去會超過負重上限就被拒；剛好到上限可以買', () => {
    const game = townGame({ gold: 1000 })

    expect(game.dispatch({ type: 'buy', itemId: 'potion', quantity: 46 })).toEqual({ ok: false, reason: 'overweight' })
    expect(game.snapshot().inventory).toMatchObject({ gold: 1000, weight: 0 })

    expect(game.dispatch({ type: 'buy', itemId: 'potion', quantity: 45 })).toEqual({ ok: true })
    expect(game.snapshot().inventory).toMatchObject({ gold: 775, weight: 90, load: 'full' })
  })

  it('不在商人旁邊、或站在別種 NPC 旁邊都不能買', () => {
    const farAway = townGame({ gold: 100 }, {}, { x: 0, y: 2 })
    const nextToVault = atVault({ gold: 100 })

    expect(farAway.dispatch({ type: 'buy', itemId: 'potion' })).toEqual({ ok: false, reason: 'out-of-reach' })
    expect(nextToVault.dispatch({ type: 'buy', itemId: 'potion' })).toEqual({ ok: false, reason: 'out-of-reach' })
    expect(farAway.snapshot().inventory.gold).toBe(100)
    expect(nextToVault.snapshot().inventory.gold).toBe(100)
  })
})

describe('商店：賣出', () => {
  it('依基準價的一半賣出（無條件捨去）：道具離開背包、金幣增加，發出交易事件與 save-due', () => {
    const game = townGame({ pack: [entry('sword')] })

    expect(game.dispatch({ type: 'sell', itemId: 'sword' })).toEqual({ ok: true })

    expect(game.snapshot().inventory).toMatchObject({ gold: 5, weight: 0, pack: [] })
    expect(game.drainEvents()).toEqual([{ type: 'transaction', action: 'sell', itemId: 'sword', name: '短劍', rarity: 'common', enhancement: 0, quantity: 1, gold: 5 }, { type: 'save-due' }])
  })

  it('疊放的道具可以只賣一部分；單價 2.5 捨去成 2', () => {
    const game = townGame({ pack: [entry('potion', 3), entry('shell', 4)] })

    game.dispatch({ type: 'sell', itemId: 'potion', quantity: 2 })
    game.dispatch({ type: 'sell', itemId: 'shell', quantity: 4 })

    expect(game.snapshot().inventory).toMatchObject({ gold: 8, pack: [{ item: { id: 'potion' }, quantity: 1 }] })
  })

  it('沒有的道具、數量超過持有、穿在身上的裝備都賣不掉', () => {
    const game = townGame({ pack: [entry('shell', 2)], ...wearing({ weapon: 'blade' }) })

    expect(game.dispatch({ type: 'sell', itemId: 'vest' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'sell', itemId: 'shell', quantity: 3 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch({ type: 'sell', itemId: 'blade' })).toEqual({ ok: false, reason: 'item-equipped' })

    expect(game.snapshot().inventory).toMatchObject({ gold: 0, pack: [{ item: { id: 'shell' }, quantity: 2 }], equipment: { weapon: [{ id: 'blade' }] } })
    expect(game.drainEvents()).toEqual([])
  })

  it('不在商人旁邊不能賣', () => {
    const game = atVault({ pack: [entry('sword')] })

    expect(game.dispatch({ type: 'sell', itemId: 'sword' })).toEqual({ ok: false, reason: 'out-of-reach' })
    expect(game.snapshot().inventory).toMatchObject({ gold: 0, pack: [{ item: { id: 'sword' } }] })
  })
})

describe('倉庫', () => {
  it('存入：道具離開背包、負重減少，倉庫快照列出它；發出交易事件與 save-due', () => {
    const game = atVault({ pack: [entry('potion', 3)] })
    expect(game.snapshot().inventory.weight).toBe(6)

    expect(game.dispatch({ type: 'deposit', itemId: 'potion', quantity: 2 })).toEqual({ ok: true })

    expect(game.snapshot().inventory).toMatchObject({ weight: 2, pack: [{ item: { id: 'potion' }, quantity: 1 }] })
    expect(game.snapshot().storage).toMatchObject([{ item: { id: 'potion', name: '藥水' }, quantity: 2 }])
    expect(game.drainEvents()).toEqual([{ type: 'transaction', action: 'deposit', itemId: 'potion', name: '藥水', rarity: 'common', enhancement: 0, quantity: 2, gold: 0 }, { type: 'save-due' }])
  })

  it('取出：回到背包、負重增加；再存同一種會疊在一起', () => {
    const game = atVault({ gold: 100, pack: [entry('potion', 2)] }, { storage: [entry('potion', 3), entry('sword')] })

    expect(game.dispatch({ type: 'withdraw', itemId: 'potion', quantity: 3 })).toEqual({ ok: true })
    expect(game.snapshot().inventory.gold).toBe(50)
    expect(game.snapshot().inventory).toMatchObject({ weight: 10, pack: [{ item: { id: 'potion' }, quantity: 5 }] })
    expect(game.snapshot().storage).toMatchObject([{ item: { id: 'sword' }, quantity: 1 }])

    game.dispatch({ type: 'deposit', itemId: 'potion', quantity: 1 })
    game.dispatch({ type: 'deposit', itemId: 'potion', quantity: 1 })
    expect(game.snapshot().storage).toMatchObject([{ item: { id: 'sword' } }, { item: { id: 'potion' }, quantity: 2 }])
    expect(game.drainEvents().filter(event => event.type === 'save-due')).toHaveLength(3)
  })

  it('倉庫裡的道具不計負重：倉庫塞很多也不影響負重狀態', () => {
    const game = atVault({}, { storage: [entry('shell', 200)] })

    expect(game.snapshot().inventory).toMatchObject({ weight: 0, capacity: 90, load: 'normal' })
  })

  it('存進倉庫讓負重降檔、取出讓負重升檔，都發出 encumbrance-changed', () => {
    const game = atVault({ gold: 50, pack: [entry('shell', 46)] })
    expect(game.snapshot().inventory.load).toBe('heavy')

    game.dispatch({ type: 'deposit', itemId: 'shell', quantity: 10 })
    expect(game.drainEvents().filter(event => event.type === 'encumbrance-changed')).toEqual([{ type: 'encumbrance-changed', from: 'heavy', load: 'normal' }])

    game.dispatch({ type: 'withdraw', itemId: 'shell', quantity: 10 })
    expect(game.drainEvents().filter(event => event.type === 'encumbrance-changed')).toEqual([{ type: 'encumbrance-changed', from: 'normal', load: 'heavy' }])
  })

  it('穿在身上的裝備不能存；背包裡另有一件同款就存那一件', () => {
    const worn = atVault({ ...wearing({ weapon: 'sword' }) })
    expect(worn.dispatch({ type: 'deposit', itemId: 'sword' })).toEqual({ ok: false, reason: 'item-equipped' })
    expect(worn.snapshot().storage).toEqual([])

    const spare = atVault({ pack: [entry('sword')], ...wearing({ weapon: 'sword' }) })
    expect(spare.dispatch({ type: 'deposit', itemId: 'sword' })).toEqual({ ok: true })
    expect(spare.snapshot().inventory).toMatchObject({ pack: [], equipment: { weapon: [{ id: 'sword' }] } })
    expect(spare.snapshot().storage).toMatchObject([{ item: { id: 'sword' }, quantity: 1 }])
  })

  it('沒有的道具、不正確的數量被拒，什麼都不變也不存檔', () => {
    const game = atVault({ pack: [entry('potion')] }, { storage: [entry('shell')] })

    expect(game.dispatch({ type: 'deposit', itemId: 'vest' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'deposit', itemId: 'potion', quantity: 2 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch({ type: 'withdraw', itemId: 'potion' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'withdraw', itemId: 'shell', quantity: 0 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch({ type: 'withdraw', itemId: 'shell', quantity: 2 })).toEqual({ ok: false, reason: 'invalid-quantity' })

    expect(game.snapshot().inventory.pack).toHaveLength(1)
    expect(game.snapshot().storage).toHaveLength(1)
    expect(game.drainEvents()).toEqual([])
  })

  it('取出後會超過負重上限就被拒', () => {
    const game = atVault({ gold: 100, pack: [entry('shell', 89)] }, { storage: [entry('potion')] })

    expect(game.dispatch({ type: 'withdraw', itemId: 'potion' })).toEqual({ ok: false, reason: 'overweight' })
    expect(game.snapshot().inventory.gold).toBe(100)
    expect(game.snapshot().storage).toMatchObject([{ item: { id: 'potion' } }])
  })

  it('不在倉庫管理員旁邊、或站在商人旁邊都不能存取', () => {
    const atShop = townGame({ pack: [entry('potion')] }, { storage: [entry('shell')] })

    expect(atShop.dispatch({ type: 'deposit', itemId: 'potion' })).toEqual({ ok: false, reason: 'out-of-reach' })
    expect(atShop.dispatch({ type: 'withdraw', itemId: 'shell' })).toEqual({ ok: false, reason: 'out-of-reach' })
    expect(atShop.snapshot().inventory.pack).toHaveLength(1)
    expect(atShop.snapshot().storage).toHaveLength(1)
  })
})

describe('城鎮服務的快照', () => {
  function everyObject(value: unknown, found: object[] = []): object[] {
    if (typeof value === 'object' && value !== null) {
      found.push(value)
      for (const child of Object.values(value)) everyObject(child, found)
    }
    return found
  }

  it('NPC、商品與倉庫每一層都是凍結的；改快照不影響買賣', () => {
    const game = atVault({ gold: 20 }, { storage: [entry('potion', 2)] })
    game.advance(10)
    const snapshot = game.snapshot()

    expect(everyObject(snapshot.npcs).every(Object.isFrozen)).toBe(true)
    expect(everyObject(snapshot.storage).every(Object.isFrozen)).toBe(true)
    const stock = snapshot.npcs[0]?.stock[0]
    expect(() => {
      ;(stock as { price: number }).price = 1
    }).toThrow(TypeError)

    const near = townGame({ gold: 20 })
    near.dispatch({ type: 'buy', itemId: 'potion' })
    expect(near.snapshot().inventory.gold).toBe(15)
  })
})

describe('倉庫格數與領取手續費', () => {
  it('領取每次收 50 金幣，不論領幾個；交易事件帶手續費；存入免費', () => {
    const game = atVault({ gold: 120, pack: [] }, { storage: [entry('shell', 10)] })

    expect(game.dispatch({ type: 'withdraw', itemId: 'shell', quantity: 10 })).toEqual({ ok: true })
    expect(game.snapshot().inventory.gold).toBe(70)
    expect(game.drainEvents()[0]).toMatchObject({ type: 'transaction', action: 'withdraw', quantity: 10, gold: 50 })

    expect(game.dispatch({ type: 'deposit', itemId: 'shell', quantity: 10 })).toEqual({ ok: true })
    expect(game.snapshot().inventory.gold).toBe(70)
  })

  it('金幣不足 50 就拒絕領取，不扣費、道具不動；手續費不隨金幣倍率變', () => {
    const poor = atVault({ gold: 49 }, { storage: [entry('shell', 2)] })
    expect(poor.dispatch({ type: 'withdraw', itemId: 'shell' })).toEqual({ ok: false, reason: 'insufficient-gold' })
    expect(poor.snapshot()).toMatchObject({ inventory: { gold: 49, pack: [] }, storage: [{ quantity: 2 }] })

    const rich = atVault({ gold: 100 }, { storage: [entry('shell', 2)], rates: { gold: 50 } })
    rich.dispatch({ type: 'withdraw', itemId: 'shell' })
    expect(rich.snapshot().inventory.gold).toBe(50)
  })

  it('格數：堆疊每種一格、裝備每個實例一格；快照列出已用格數、上限與手續費', () => {
    const game = atVault({}, { storage: [entry('shell', 99), entry('potion', 5), entry('sword', 3), { itemId: 'sword', quantity: 1, enhancement: 2 }] })

    expect(game.snapshot().storageInfo).toEqual({ used: 6, limit: 80, withdrawFee: 50 })
  })

  it('滿格（80）時存入新的一格被拒為 storage-full、道具不動；存入已有堆疊不占新格', () => {
    const game = atVault({ pack: [entry('shell', 5), entry('potion', 2)] }, { storage: [entry("sword", 78), entry('shell', 1)] })
    expect(game.snapshot().storageInfo.used).toBe(79)

    expect(game.dispatch({ type: 'deposit', itemId: 'shell', quantity: 5 })).toEqual({ ok: true })
    expect(game.snapshot().storageInfo.used).toBe(79)
    expect(game.dispatch({ type: 'deposit', itemId: 'potion' })).toEqual({ ok: true })
    expect(game.snapshot().storageInfo.used).toBe(80)
    expect(game.dispatch({ type: 'deposit', itemId: 'potion' })).toEqual({ ok: true })
    expect(game.snapshot().storageInfo.used).toBe(80)
  })

  it('滿格時存裝備被拒，背包不動', () => {
    const game = atVault({ pack: [entry('sword')] }, { storage: [entry("sword", 80)] })

    expect(game.dispatch({ type: 'deposit', itemId: 'sword' })).toEqual({ ok: false, reason: 'storage-full' })
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'sword' }, quantity: 1 }])
    expect(game.snapshot().storageInfo.used).toBe(80)
  })
})

describe('金幣上限', () => {
  it('賣出加到 20 億為止、多的丟棄', () => {
    const game = townGame({ gold: 1_999_999_999, pack: [entry('sword', 3)] })

    expect(game.dispatch({ type: 'sell', itemId: 'sword', quantity: 3 })).toEqual({ ok: true })
    expect(game.snapshot().inventory.gold).toBe(2_000_000_000)
  })
})

describe('商店：整批賣出', () => {
  const potion = { itemId: 'potion', quantity: 2, enhancement: 0, unitPrice: 2 }
  const sword = { itemId: 'sword', quantity: 1, enhancement: 0, unitPrice: 5 }
  const sale = { type: 'sell-batch', npcId: 'shop', lines: [potion, sword] } as const

  it('背包順序相反、同類增加時仍只賣指定數量，各筆成交後只存一次', () => {
    const game = townGame({ gold: 7, pack: [entry('sword'), entry('potion', 5), entry('vest')] })
    expect(game.dispatch(sale)).toEqual({ ok: true })
    expect(game.snapshot().inventory).toMatchObject({ gold: 16, pack: [{ item: { id: 'potion' }, quantity: 3 }, { item: { id: 'vest' } }] })
    expect(game.drainEvents()).toMatchObject([
      { type: 'transaction', action: 'sell', itemId: 'potion', quantity: 2, gold: 4 },
      { type: 'transaction', action: 'sell', itemId: 'sword', quantity: 1, gold: 5 },
      { type: 'save-due' },
    ])
  })

  it('最後一筆失效時整批取消，金幣、背包與穿戴不變，也不發交易或存檔事件', () => {
    const game = townGame({ gold: 8, pack: [entry('vest'), entry('potion', 5), entry('sword'), entry('arrow'), entry('token'), { ...entry('waystone'), remainingMs: 2000 }, { ...entry('timer'), remainingMs: 5000 }], ...wearing({ weapon: 'blade' }) }, {
      items: {
        ...testItems,
        token: { name: '任務', price: 80, weight: 0, kind: 'misc', rarity: 'common', quest: true },
        timer: { name: '限時', price: 20, weight: 0, kind: 'misc', rarity: 'common', timed: { durationMs: 6000 } },
      },
    })
    const before = game.snapshot().inventory
    const cases = [
      [potion, 'invalid-quantity'],
      [{ ...sword, quantity: 2 }, 'invalid-quantity'],
      [{ ...sword, quantity: 0 }, 'invalid-quantity'],
      [{ ...sword, quantity: 1.2 }, 'invalid-quantity'],
      [{ ...sword, enhancement: -1 }, 'invalid-quantity'],
      [{ ...sword, quantity: Number.MAX_SAFE_INTEGER + 1 }, 'invalid-quantity'],
      [{ ...sword, unitPrice: 6 }, 'price-changed'],
      [{ ...sword, itemId: 'blade' }, 'item-equipped'],
      [{ ...sword, itemId: 'missing' }, 'item-not-found'],
      [{ ...sword, itemId: 'arrow', unitPrice: 0 }, 'not-sellable'],
      [{ ...sword, itemId: 'waystone', unitPrice: 50 }, 'item-bound'],
      [{ ...sword, itemId: 'token', unitPrice: 40 }, 'item-bound'],
      [{ ...sword, itemId: 'timer', unitPrice: 10 }, 'not-sellable'],
    ] as const
    for (const [last, reason] of cases) {
      expect(game.dispatch({ ...sale, lines: [potion, last] })).toEqual({ ok: false, reason })
      expect(game.snapshot().inventory).toEqual(before)
      expect(game.drainEvents()).toEqual([])
    }
  })

  it('拒絕空單、離開商人、指定錯誤商人及最後一筆超過金幣上限，剛好達上限仍能成交', () => {
    const pack = [entry('sword'), entry('potion', 2)]
    const game = townGame({ pack, gold: 1_999_999_992 })
    const before = game.snapshot().inventory
    expect(game.dispatch({ ...sale, lines: [] })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch(sale)).toEqual({ ok: false, reason: 'gold-cap' })
    expect(game.dispatch({ ...sale, npcId: 'other' })).toEqual({ ok: false, reason: 'out-of-reach' })
    expect(atVault({ pack }).dispatch(sale)).toEqual({ ok: false, reason: 'out-of-reach' })
    expect(game.snapshot().inventory).toEqual(before)
    expect(game.drainEvents()).toEqual([])
    const fits = townGame({ pack, gold: 1_999_999_991 })
    expect(fits.dispatch(sale)).toEqual({ ok: true })
    expect(fits.snapshot().inventory.gold).toBe(2_000_000_000)
  })

  it('依強化階分組預覽，調價後不能沿用舊報價', () => {
    const game = townGame({ gold: 30, pack: [entry('sword'), { ...entry('sword'), enhancement: 1 }, entry('sword'), entry('shell')] })
    const lines = [{ ...sword, enhancement: 1 }, { ...sword, quantity: 2 }]
    const inventory = game.snapshot().inventory
    expect(previewSale(inventory, lines)).toEqual({ ok: true, gold: 15, weight: 1 })
    expect(previewSale(inventory, lines, 1.5)).toEqual({ ok: false, reason: 'price-changed' })
    expect(previewSale(inventory, [{ ...sword, quantity: 3 }])).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(previewSale({ ...inventory, gold: 1_999_999_986 }, lines)).toEqual({ ok: false, reason: 'gold-cap' })
    expect(game.dispatch({ ...sale, lines })).toEqual({ ok: true })
    expect(game.snapshot().inventory).toMatchObject({ gold: 45, weight: 1, pack: [{ item: { id: 'shell' } }] })
  })

  it('全選只納入普通、未強化、有正賣價、未綁定且不限時的雜物', () => {
    const [shell, potion] = townGame({ pack: [entry('shell'), entry('potion')] }).snapshot().inventory.pack
    expect(isSaleJunk(shell)).toBe(true)
    expect(isSaleJunk(potion)).toBe(false)
    expect(isSaleJunk({ ...shell, remainingMs: 1000 })).toBe(false)
    for (const patch of [{ rarity: 'rare' }, { enhancement: 1 }, { bound: true }, { quest: true }, { price: 1 }] as const) {
      expect(isSaleJunk({ ...shell, item: { ...shell.item, ...patch } })).toBe(false)
    }
  })

  it('最大購買量計入穿戴與彈藥，小數剛好滿載能買，缺錢或超重可為零', () => {
    const inventory = { gold: 2000, pack: [], equipment: { weapon: [{ itemId: 'sword', enhancement: 0 }] }, ammo: { itemId: 'arrow', quantity: 2 } }
    const stock = [{ itemId: 'arrow', price: 1 }]
    expect(buyItem(inventory, testItems, stock, 'arrow', 898, 94, 1).ok).toBe(true)
    expect(buyItem(inventory, testItems, stock, 'arrow', 899, 94, 1)).toEqual({ ok: false, reason: 'overweight' })
    const wallet = { gold: 2000, weight: 4.2, capacity: 94 }
    expect(purchaseLimit(wallet, 1, 0.1)).toBe(898)
    expect(purchaseLimit(wallet, 3, 0.1)).toBe(666)
    expect(purchaseLimit(wallet, 2001, 0.1)).toBe(0)
    expect(purchaseLimit({ ...wallet, weight: 94 }, 1, 0.1)).toBe(0)
    expect(purchaseLimit({ ...wallet, weight: 95 }, 1, 0)).toBe(0)
    expect(purchaseLimit(wallet, 20, 0)).toBe(100)
  })
})
