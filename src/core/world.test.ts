import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap, type Portal } from './map'
import { mulberry32 } from './random'
import { asSettlement, testZone } from './test-worlds'
import { collectUntil, createGameWithCharacter, createGameWithInventory, createTestGame, monsterKind, scriptedRandom, testItems, testSkills, testClasses, gearData, noGear, bossKind } from './test-support'
import type { World } from './world'

const bare = { gold: 0, pack: [], ...noGear }
const row = (length: number) => '.'.repeat(length)

/** 甲：x 0–7，(7, 0) 通往乙的 (1, 0)，木樁在 (2, 0)；乙：x 0–11，(0, 0) 通往甲的 (6, 0)，木樁在 (5, 0)、首領在 (11, 0)。城鎮是甲。 */
function twoMaps(overrides: { readonly aPortal?: Partial<Portal>; readonly bMonster?: 'dummy' | 'brute' } = {}): World {
  const a = parseMap([row(8)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 2, y: 0 } }], {
    name: '甲',
    portals: [{ at: { x: 7, y: 0 }, to: 'b', arrival: { x: 1, y: 0 }, ...overrides.aPortal }],
  })
  const b = parseMap([row(12)], { x: 1, y: 0 }, [{ kind: overrides.bMonster ?? 'dummy', at: { x: 5, y: 0 } }], {
    name: '乙',
    entrance: { x: 1, y: 0 },
    bossSpawns: [{ id: 'b-boss', kind: 'boss', at: { x: 11, y: 0 } }],
    portals: [{ at: { x: 0, y: 0 }, to: 'a', arrival: { x: 6, y: 0 } }],
  })
  return { maps: { a: asSettlement(a), b }, start: 'a', zones: [testZone('b', 'home', { shallow: [overrides.bMonster ?? 'dummy'] })] }
}

const dummy = monsterKind()
/** 乙地圖的主動怪：離乙的落腳點 4 格，一擊就能打死劍士。 */
const brute = monsterKind({ name: '凶獸', behaviour: 'aggressive', sightRange: 5, attack: 500, attackIntervalMs: 1000, maxHp: 1000 })
const kinds = { dummy, brute, boss: bossKind() }

function goToB(game: ReturnType<typeof createTestGame>) {
  game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
  collectUntil(game, found => found.some(event => event.type === 'map-changed'))
}

describe('場景切換點', () => {
  it('新遊戲從起點地圖開始；走上切換點就換到目標地圖的落腳點，發出 map-changed，路徑與目標都清掉', () => {
    const game = createGameWithCharacter(twoMaps(), { monsterKinds: kinds })
    expect(game.snapshot().mapId).toBe('a')

    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    const events = collectUntil(game, found => found.some(event => event.type === 'map-changed'))

    expect(events.filter(event => event.type === 'map-changed')).toEqual([{ type: 'map-changed', mapId: 'b', name: '乙' }])
    expect(game.snapshot().mapId).toBe('b')
    expect(game.snapshot().player).toEqual({ x: 1, y: 0, destination: null, target: null, pickupTarget: null, interactTarget: null })
  })

  it('路線上的最終目的地在切換點之後，也在落腳點停下，不會接著走；落腳點不會把人彈回去', () => {
    const game = createGameWithCharacter(twoMaps(), { monsterKinds: kinds })
    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    game.advance(3000)

    expect(game.snapshot().mapId).toBe('b')
    expect(game.snapshot().player).toMatchObject({ x: 1, y: 0, destination: null })
    expect(game.drainEvents().filter(event => event.type === 'map-changed')).toHaveLength(1)
  })

  it('追擊中穿過切換點：攻擊目標也一併解除', () => {
    const game = createGameWithCharacter(twoMaps(), { monsterKinds: kinds })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(10)
    expect(game.snapshot().player.target).toBe(1)

    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))

    expect(game.snapshot().player.target).toBeNull()
  })

  it('從乙走回甲再走過去，來回都正常，每次換圖各發一次事件', () => {
    const game = createGameWithCharacter(twoMaps(), { monsterKinds: kinds })
    goToB(game)
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })

    const events = collectUntil(game, found => found.some(event => event.type === 'map-changed'))

    expect(events.filter(event => event.type === 'map-changed')).toEqual([{ type: 'map-changed', mapId: 'a', name: '甲' }])
    expect(game.snapshot()).toMatchObject({ mapId: 'a', player: { x: 6, y: 0 } })
  })
})

describe('怪物只存在於目前的地圖', () => {
  it('快照只列這張地圖的怪物；離開再回來，怪物依生成點重新生成（滿 HP、在原位）', () => {
    const game = createGameWithCharacter(twoMaps(), { monsterKinds: kinds, random: scriptedRandom(0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'attack'))
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 27, mode: 'aggro' })

    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().monsters.map(({ id, x }) => ({ id, x }))).toEqual([{ id: 1, x: 5 }, { id: 2, x: 11 }])

    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().monsters).toMatchObject([{ id: 1, x: 2, hp: 40, mode: 'idle' }])
  })
})

describe('地上的道具', () => {
  const pack = { gold: 0, pack: [{ itemId: 'shell', quantity: 2 }], ...noGear }

  it('留在掉落的那張地圖：換場景後快照看不到，回來還在，仍會依自己的計時消失', () => {
    const game = createGameWithInventory(twoMaps(), pack, { monsterKinds: kinds })
    game.dispatch({ type: 'drop', itemId: 'shell' })
    const dropped = game.snapshot().groundItems
    expect(dropped).toMatchObject([{ x: 0, y: 0, loot: { kind: 'item', itemId: 'shell' } }])

    goToB(game)
    expect(game.snapshot().groundItems).toEqual([])
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().groundItems).toEqual(dropped)

    game.dispatch({ type: 'pick-up', groundItemId: dropped[0]?.id ?? 0 })
    expect(game.snapshot().player.pickupTarget).toBe(dropped[0]?.id)
  })

  it('不在這張地圖上的道具撿不到；人不在的時候時間到了照樣消失', () => {
    const game = createGameWithInventory(twoMaps(), pack, { monsterKinds: kinds })
    game.dispatch({ type: 'drop', itemId: 'shell' })
    const id = game.snapshot().groundItems[0]?.id ?? 0
    goToB(game)

    expect(game.dispatch({ type: 'pick-up', groundItemId: id })).toEqual({ ok: false, reason: 'ground-item-not-found' })

    game.advance(60_000)
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    const events = collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().groundItems).toEqual([])
    expect(events).toContainEqual({ type: 'item-expired', groundItemId: id, loot: { kind: 'item', itemId: 'shell', name: '甲殼', rarity: 'common', enhancement: 0, quantity: 1 } })
  })
})

describe('回城與死亡', () => {
  it('在乙使用回城卷軸：回到乙綁定的據點（甲）的出生點，發出 map-changed 與 returned-to-settlement', () => {
    const game = createGameWithInventory(twoMaps(), { ...bare, pack: [{ itemId: 'scroll', quantity: 1 }] }, { monsterKinds: kinds })
    goToB(game)
    game.drainEvents()

    expect(game.dispatch({ type: 'return-to-settlement' })).toEqual({ ok: true })

    expect(game.drainEvents().filter(event => event.type === 'map-changed' || event.type === 'returned-to-settlement')).toEqual([
      { type: 'map-changed', mapId: 'a', name: '甲' },
      { type: 'returned-to-settlement', at: { x: 0, y: 0 } },
    ])
    expect(game.snapshot()).toMatchObject({ mapId: 'a', player: { x: 0, y: 0 } })
  })

  it('在乙被打倒：在城鎮那張地圖的出生點滿血復活', () => {
    const game = createGameWithCharacter(twoMaps({ bMonster: 'brute' }), { monsterKinds: kinds, random: scriptedRandom(0.5) })
    goToB(game)

    const events = collectUntil(game, found => found.some(event => event.type === 'player-died'))

    expect(events.slice(-3)).toMatchObject([{ type: 'player-died', mapId: 'b' }, { type: 'map-changed', mapId: 'a', name: '甲' }, { type: 'save-due' }])
    expect(game.snapshot()).toMatchObject({ mapId: 'a', character: { hp: 110 }, player: { x: 0, y: 0 } })
    expect(game.snapshot().monsters.map(({ kind }) => kind)).toEqual(['dummy'])
  })
})

describe('存檔裡的地圖', () => {
  it('存出再讀入：回到存檔時所在的地圖與格子', () => {
    const world = twoMaps()
    const game = createGameWithCharacter(world, { monsterKinds: kinds })
    goToB(game)
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(2000)
    const save = game.save(new Date('2026-12-14T00:00:00.000Z'))
    if (!save) throw new Error('已建角的遊戲應該能存檔')
    expect(save.player).toEqual({ mapId: 'b', x: 4, y: 0 })

    const loaded = createGame({ world, random: mulberry32(1), monsterKinds: kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })

    expect(loaded.snapshot()).toMatchObject({ mapId: 'b', player: { x: 4, y: 0 } })
    expect(loaded.snapshot().monsters.map(({ id, x }) => ({ id, x }))).toEqual([{ id: 1, x: 5 }, { id: 2, x: 11 }])
    expect(loaded.save(new Date('2026-12-14T00:00:00.000Z'))).toEqual(save)
  })

  it('存檔的地圖不存在，或位置在那張地圖上走不到：回到城鎮出生點', () => {
    const world = twoMaps()
    const save = createGameWithCharacter(world, { monsterKinds: kinds }).save(new Date('2026-12-14T00:00:00.000Z'))
    if (!save) throw new Error('已建角的遊戲應該能存檔')
    const load = (player: { mapId: string; x: number; y: number }) => createGame({ world, random: mulberry32(1), monsterKinds: kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: { ...save, player } })

    expect(load({ mapId: 'gone', x: 3, y: 0 }).snapshot()).toMatchObject({ mapId: 'a', player: { x: 0, y: 0 } })
    expect(load({ mapId: 'b', x: 30, y: 0 }).snapshot()).toMatchObject({ mapId: 'a', player: { x: 0, y: 0 } })
  })
})

describe('世界資料檢查', () => {
  const build = (world: World) => () => createTestGame(world, { monsterKinds: kinds })

  it('切換點通往不存在的地圖、落腳點走不到、落腳點本身又是切換點，都視為資料錯誤', () => {
    expect(build(twoMaps({ aPortal: { to: 'nowhere' } }))).toThrow('通往不存在的地圖：nowhere')
    expect(build(twoMaps({ aPortal: { arrival: { x: 20, y: 0 } } }))).toThrow('落腳點走不到')
    expect(build(twoMaps({ aPortal: { arrival: { x: 0, y: 0 } } }))).toThrow('落腳點本身是場景切換點')
  })

  it('起點不在世界裡、任何一張地圖的生成點引用未知怪物種類，都建立失敗', () => {
    const { maps } = twoMaps()
    expect(build({ maps, start: 'nowhere', zones: [] })).toThrow('世界沒有這張地圖：nowhere')
    expect(() => createTestGame(twoMaps({ bMonster: 'brute' }), { monsterKinds: { dummy, boss: bossKind() } })).toThrow('未知的怪物種類：brute')
  })

  it('切換點不能放在走不過去的格子上', () => {
    expect(() => parseMap(['.#'], { x: 0, y: 0 }, [], { portals: [{ at: { x: 1, y: 0 }, to: 'b', arrival: { x: 0, y: 0 } }] })).toThrow('場景切換點在不可通行的格子')
  })
})
