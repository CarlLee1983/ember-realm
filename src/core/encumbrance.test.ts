import { describe, expect, it } from 'vitest'
import { loadBand } from './encumbrance'
import { withExpeditionCapacity } from '../adventure'
import type { LootTable } from '../data/loot'
import { parseMap } from './map'
import { createGame } from './game'
import { collect, collectUntil, createGameWithInventory, gearData, monsterKind, noGear, scriptedRandom, singleMapWorld, testClasses, testItems, testSkills, type TestGameOptions, wearing } from './test-support'
import type { GameEvent } from './events'

const row = '..........'
const entry = (itemId: string, quantity = 1) => ({ itemId, quantity })
const killed = (events: readonly GameEvent[]) => events.some(event => event.type === 'killed')
const loadEvents = (events: readonly GameEvent[]) => events.filter(event => event.type === 'encumbrance-changed')

/** 力 14 的劍士負重上限 90（20 + 力量 × 5）；測試用的甲殼每個重 1，方便湊出 45% 與 100%。 */
function withPack(pack: ReturnType<typeof entry>[], options: TestGameOptions = {}, worn: Record<string, string> = {}) {
  return createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold: 0, pack, ...wearing(worn) }, options)
}

/** 玩家站在原點、怪物在隔壁格，一擊斃命後必掉 table 的內容；擊殺時背包是空的（超重不能出手），之後經存檔把背包換成 pack，回傳讀檔後的遊戲。 */
function killedMonsterDropping(pack: ReturnType<typeof entry>[], table: LootTable, rolls: readonly number[]) {
  const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
  const monsterKinds = { dummy: monsterKind({ maxHp: 1, loot: table }) }
  const killer = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, { monsterKinds, random: scriptedRandom(0.5, 0.5, ...rolls) })
  killer.dispatch({ type: 'attack', monsterId: 1 })
  collectUntil(killer, killed)
  const save = killer.save(new Date('2026-12-14T00:00:00.000Z'))
  if (!save) throw new Error('應該能存檔')
  return createGame({ world: singleMapWorld(map), random: scriptedRandom(0.5), monsterKinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: { ...save, inventory: { ...save.inventory, pack: pack.map(item => ({ ...item, enhancement: 0 })) } } })
}

/** 普通的基準機率 0.3，比例 4 封頂為必掉。 */
const swordTable: LootTable = { entries: [{ itemId: 'sword', ratio: 4 }] }
const potionTable: LootTable = { entries: [{ itemId: 'potion', ratio: 4 }] }
const goldTable: LootTable = { entries: [], gold: { min: 5, max: 5, chance: 1 } }

describe('負重上限', () => {
  it('由力量決定：力 14 時是 90，快照的角色數值與背包都帶這個上限', () => {
    const game = withPack([entry('shell', 3)])

    expect(game.snapshot().character?.derived.carryCapacity).toBe(90)
    expect(game.snapshot().inventory).toMatchObject({ weight: 3, capacity: 90, load: 'normal' })
  })

  it('分配力量點數後上限依階梯提高：力量每 2 點 +10，14 到 15 不變、到 16 才 +10', () => {
    const game = withPack([], { character: { unspentPoints: 3 } })

    game.dispatch({ type: 'allocate-points', points: { str: 1 } })
    expect(game.snapshot().inventory.capacity).toBe(90)

    game.dispatch({ type: 'allocate-points', points: { str: 1 } })
    expect(game.snapshot().inventory.capacity).toBe(100)

    game.dispatch({ type: 'allocate-points', points: { str: 1 } })
    expect(game.snapshot().character?.derived.carryCapacity).toBe(100)
  })

  it('分配力量讓比例降回 45% 以下：發出 encumbrance-changed 回到 normal', () => {
    const game = withPack([entry('shell', 41)], { character: { unspentPoints: 2 } })
    expect(game.snapshot().inventory.load).toBe('heavy')

    game.dispatch({ type: 'allocate-points', points: { str: 2 } })

    expect(game.drainEvents()).toEqual([{ type: 'encumbrance-changed', from: 'heavy', load: 'normal' }])
    expect(game.snapshot().inventory).toMatchObject({ weight: 41, capacity: 100, load: 'normal' })
  })
})

describe('負重狀態', () => {
  it('45% 以內是 normal、超過 45% 是 heavy、超過 80% 是 overloaded、達到 100% 是 full；穿在身上的裝備也計入', () => {
    const loadOf = (pack: ReturnType<typeof entry>[], worn: Record<string, string> = {}) => withPack(pack, {}, worn).snapshot().inventory.load

    expect(loadOf([entry('shell', 40)])).toBe('normal')
    expect(loadOf([entry('shell', 41)])).toBe('heavy')
    expect(loadOf([entry('shell', 72)])).toBe('heavy')
    expect(loadOf([entry('shell', 73)])).toBe('overloaded')
    expect(loadOf([entry('shell', 89)])).toBe('overloaded')
    expect(loadOf([entry('shell', 90)])).toBe('full')
    expect(loadOf([entry('shell', 40)], { weapon: 'sword', body: 'vest' })).toBe('heavy')
  })

  it('丟棄使比例跨過 45%：發出 encumbrance-changed，撿回來再跨回去又發一次；讀檔當下不發', () => {
    const game = withPack([entry('shell', 41)])
    expect(game.drainEvents()).toEqual([])

    game.dispatch({ type: 'drop', itemId: 'shell' })
    expect(loadEvents(game.drainEvents())).toEqual([{ type: 'encumbrance-changed', from: 'heavy', load: 'normal' }])

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    const events = collect(game, 100)
    expect(loadEvents(events)).toEqual([{ type: 'encumbrance-changed', from: 'normal', load: 'heavy' }])
    expect(game.snapshot().inventory.weight).toBe(41)
  })

  it('同一個狀態內重量改變不重複發事件', () => {
    const game = withPack([entry('shell', 60)])

    game.dispatch({ type: 'drop', itemId: 'shell', quantity: 10 })

    expect(game.drainEvents().map(event => event.type)).toEqual(['dropped'])
  })
})

describe('負重與自然回復', () => {
  it('負重剛好 45% 時照常回復；超過 45% 就停止，降回來後恢復', () => {
    const half = withPack([entry('shell', 40)], { character: { hp: 50 } })
    collect(half, 10)
    expect(half.snapshot().character?.hp).toBe(56)

    const heavy = withPack([entry('shell', 41)], { character: { hp: 50 } })
    collect(heavy, 60_000)
    expect(heavy.snapshot().character?.hp).toBe(50)

    heavy.dispatch({ type: 'drop', itemId: 'shell' })
    collect(heavy, 10)
    expect(heavy.snapshot().character?.hp).toBe(56)
  })

  it('負重已滿也不回復', () => {
    const game = withPack([entry('shell', 90)], { character: { hp: 50 } })

    collect(game, 60_000)

    expect(game.snapshot().character?.hp).toBe(50)
  })
})

describe('負重與撿取', () => {
  it('撿起後剛好 100%：允許，並發出 full', () => {
    const game = killedMonsterDropping([entry('shell', 88)], potionTable, [0.5])

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    const events = collect(game, 1000)

    expect(events.map(event => event.type)).toEqual(['picked-up', 'encumbrance-changed'])
    expect(game.snapshot().inventory).toMatchObject({ weight: 90, load: 'full' })
  })

  it('撿起後會超過 100%：被拒，東西留在地上，發一次 pickup-refused', () => {
    const game = killedMonsterDropping([entry('shell', 88)], swordTable, [0.5])
    const sword = { kind: 'item', itemId: 'sword', name: '短劍', rarity: 'common', enhancement: 0, quantity: 1 }

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    const events = collect(game, 3000)

    expect(events).toEqual([{ type: 'pickup-refused', groundItemId: 1, loot: sword, reason: 'overweight' }])
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([sword])
    expect(game.snapshot().inventory.weight).toBe(88)
    expect(game.snapshot().player.pickupTarget).toBeNull()
  })

  it('背包已滿（100%）時連最輕的東西都撿不起來，丟掉東西後就撿得起來', () => {
    const game = killedMonsterDropping([entry('shell', 88), entry('potion')], swordTable, [0.5])
    expect(game.snapshot().inventory.load).toBe('full')

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    expect(collect(game, 1000).map(event => event.type)).toEqual(['pickup-refused'])

    game.dispatch({ type: 'drop', itemId: 'shell', quantity: 4 })
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    const events = collect(game, 1000)

    expect(events.filter(event => event.type === 'picked-up')).toHaveLength(1)
    expect(game.snapshot().inventory.weight).toBe(90)
  })

  it('金幣沒有重量：負重已滿時仍可撿', () => {
    const game = killedMonsterDropping([entry('shell', 90)], goldTable, [0, 0.5])

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    const events = collect(game, 1000)

    expect(events.map(event => event.type)).toEqual(['picked-up'])
    expect(game.snapshot().inventory).toMatchObject({ gold: 5, weight: 90, load: 'full' })
  })
})

describe('超重：不能自己出手', () => {
  const monsterMap = parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
  const overloaded = (extra: Parameters<typeof withPack>[1] = {}) => createGameWithInventory(monsterMap, { gold: 5, pack: [entry('shell', 76), entry('tonic', 2)], ...noGear }, { monsterKinds: { dummy: monsterKind({ maxHp: 1000 }) }, character: { hp: 50 }, ...extra })

  it('攻擊與技能被拒為 overloaded，不消耗 MP 與冷卻', () => {
    const game = overloaded()
    expect(game.snapshot().inventory.load).toBe('overloaded')

    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: false, reason: 'overloaded' })
        game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'rally' } })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'overloaded' })
    expect(game.snapshot().character?.mp).toBe(34)
    expect(game.snapshot().skills.find(skill => skill.id === 'rally')?.cooldownRemainingMs).toBe(0)
  })

  it('移動、用藥、丟棄、回城以外的逃生動作照常：移動與丟棄成功，丟到 80% 以下後又能攻擊', () => {
    const game = overloaded()

    expect(game.dispatch({ type: 'move', to: { x: 5, y: 0 } })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'drop', itemId: 'shell', quantity: 10 })).toEqual({ ok: true })

    expect(game.snapshot().inventory.load).toBe('heavy')
    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
  })

  it('增益到期使上限下降而跨進超重：進行中的攻擊鎖定中止並發一次 encumbrance-changed，道具不丟', () => {
    const game = createGameWithInventory(monsterMap, { gold: 0, pack: [entry('shell', 80)], ...noGear }, { monsterKinds: { dummy: monsterKind({ maxHp: 1000 }) }, learned: ['might'] })
    game.dispatch({ type: 'drop', itemId: 'shell', quantity: 10 })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'might' } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    collect(game, 1000)
    expect(game.snapshot().inventory).toMatchObject({ weight: 80, load: 'heavy' })
    game.dispatch({ type: 'attack', monsterId: 1 })
    expect(game.snapshot().player.target).toBe(1)

    const events = collect(game, 6000)

    expect(loadEvents(events)).toEqual([{ type: 'encumbrance-changed', from: 'heavy', load: 'overloaded' }])
    expect(game.snapshot().player.target).toBeNull()
    expect(game.snapshot().inventory).toMatchObject({ weight: 80, capacity: 90 })
  })
})

it('試玩達 50%、83%、100% 當下換檔，實際容量也依百分之一重量比較', () => {
  expect([49.99, 50, 82.99, 83, 99.99, 100].map(weight => loadBand(weight, 100, true)))
    .toEqual(['normal', 'heavy', 'heavy', 'overloaded', 'overloaded', 'full'])
  expect(loadBand(494.67, 596, true)).toBe('heavy')
  expect(loadBand(494.68, 596, true)).toBe('overloaded')
})

it('試玩滿載可喝藥與卸貨，降至一半以下才恢復自然回復', () => {
  const game = withPack([entry('shell', 595), entry('tonic')], { classes: withExpeditionCapacity(testClasses), character: { hp: 20 } })
  expect(game.snapshot().inventory.load).toBe('full')
  expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: true })
  expect(game.snapshot().inventory.load).toBe('overloaded')
  expect(game.dispatch({ type: 'drop', itemId: 'shell', quantity: 297 })).toEqual({ ok: true })
  expect(game.snapshot().inventory.load).toBe('heavy')
  const hp = game.snapshot().character!.hp
  collect(game, 6000)
  expect(game.snapshot().character!.hp).toBe(hp)
  game.dispatch({ type: 'drop', itemId: 'shell' })
  expect(game.snapshot().inventory.load).toBe('normal')
  collect(game, 6000)
  expect(game.snapshot().character!.hp).toBeGreaterThan(hp)
})
