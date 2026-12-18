import { describe, expect, it } from 'vitest'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { collectUntil, createGameWithInventory, gearData, monsterKind, noGear, testClasses, testItems, testSkills, bossKind } from './test-support'
import { asSettlement, twoTownWorld } from './test-worlds'
import type { SaveData } from './save'
import type { World } from './world'

const kinds = { dummy: monsterKind(), boss: bossKind() }
const savedAt = new Date('2026-12-14T00:00:00.000Z')
const purse = (gold: number, pack: SaveData['storage'] = []) => ({ gold, pack, ...noGear })
const waystone = [{ itemId: 'waystone', enhancement: 0, quantity: 1, remainingMs: 60_000 }]

/** 已建角、站在甲鎮出生點的遊戲；visited 是到訪清單（預設兩個據點都到訪過）。 */
function startGame(inventory: ReturnType<typeof purse>, visited: readonly string[] = ['alpha', 'beta'], character?: Partial<SaveData['character']>): Game {
  const world = twoTownWorld()
  const save = createGameWithInventory(world, inventory, { monsterKinds: kinds, character }).save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return createGame({ world, random: mulberry32(1), monsterKinds: kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: { ...save, visitedSettlements: [...visited] } })
}

/** 走到 (x, y) 並停下。 */
function standAt(game: Game, x: number, y: number) {
  game.dispatch({ type: 'move', to: { x, y } })
  game.advance(2000)
}

const teleported = (game: Game) => game.drainEvents().filter(event => event.type === 'teleported')

describe('傳送師', () => {
  it('站在傳送師旁付傳送費：落在目的據點的出生點，依序發傳送與存檔事件，之後地圖在乙鎮', () => {
    const game = startGame(purse(1000))
    standAt(game, 6, 0)
    game.drainEvents()

    expect(game.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ mapId: 'beta', player: { x: 2, y: 0 }, inventory: { gold: 400 } })
    expect(game.drainEvents()).toEqual([
      { type: 'map-changed', mapId: 'beta', name: '乙鎮' },
      { type: 'teleported', at: { x: 2, y: 0 }, fromMapId: 'alpha', settlementId: 'beta', name: '乙鎮', gold: 600, source: 'teleporter' },
      { type: 'save-due' },
    ])
  })

  it('傳送費依目的地查表：到第一個據點 150、到第二個據點 600', () => {
    const game = startGame(purse(1000))
    standAt(game, 6, 0)
    game.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })
    standAt(game, 6, 0)

    expect(game.dispatch({ type: 'teleport', settlementId: 'alpha', source: 'teleporter' })).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ mapId: 'alpha', inventory: { gold: 250 } })
  })

  it('快照的據點清單帶每個據點的傳送費、到訪與所在', () => {
    const game = startGame(purse(0), ['alpha'])

    expect(game.snapshot().settlements).toEqual([
      { id: 'alpha', name: '甲鎮', visited: true, fee: 150, here: true },
      { id: 'beta', name: '乙鎮', visited: false, fee: 600, here: false },
    ])
  })

  it('離傳送師太遠：被拒為 out-of-reach，不扣錢、不動位置', () => {
    const game = startGame(purse(1000))

    expect(game.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })).toEqual({ ok: false, reason: 'out-of-reach' })

    expect(game.snapshot()).toMatchObject({ mapId: 'alpha', player: { x: 2, y: 0 }, inventory: { gold: 1000 } })
    expect(teleported(game)).toEqual([])
  })

  it('據點不存在、還沒到訪、已在那個據點：各自被拒，不扣錢', () => {
    const game = startGame(purse(1000), ['alpha'])
    standAt(game, 6, 0)

    expect(game.dispatch({ type: 'teleport', settlementId: 'nowhere', source: 'teleporter' })).toEqual({ ok: false, reason: 'settlement-not-found' })
    expect(game.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })).toEqual({ ok: false, reason: 'settlement-unvisited' })
    expect(game.dispatch({ type: 'teleport', settlementId: 'alpha', source: 'teleporter' })).toEqual({ ok: false, reason: 'already-here' })

    expect(game.snapshot()).toMatchObject({ mapId: 'alpha', inventory: { gold: 1000 } })
    expect(teleported(game)).toEqual([])
  })

  it('金幣差一點：被拒為 insufficient-gold，不扣錢也不傳', () => {
    const game = startGame(purse(599))
    standAt(game, 6, 0)

    expect(game.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })).toEqual({ ok: false, reason: 'insufficient-gold' })
    expect(game.snapshot()).toMatchObject({ mapId: 'alpha', inventory: { gold: 599 } })

    game.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })
    expect(teleported(game)).toEqual([])
  })

  it('傳送清掉移動路徑與互動目標', () => {
    const game = startGame(purse(1000))
    standAt(game, 6, 0)
    game.dispatch({ type: 'interact', npcId: 'keeper' })
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    expect(game.snapshot().player).toMatchObject({ destination: { x: 4, y: 0 } })

    game.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })

    expect(game.snapshot().player).toMatchObject({ x: 2, y: 0, destination: null, target: null, pickupTarget: null, interactTarget: null })
  })

  it('傳送不算戰鬥：自然回復照原本的節奏走，不會因為傳送而延後', () => {
    const [stay, jump] = [startGame(purse(1000), ['alpha', 'beta'], { hp: 50 }), startGame(purse(1000), ['alpha', 'beta'], { hp: 50 })]
    for (const game of [stay, jump]) standAt(game, 6, 0)
    const hpOf = (game: Game) => game.snapshot().character?.hp

    jump.dispatch({ type: 'teleport', settlementId: 'beta', source: 'teleporter' })
    stay.advance(3000)
    jump.advance(3000)

    expect(hpOf(stay)).toBeGreaterThan(50)
    expect(hpOf(jump)).toBe(hpOf(stay))
  })
})

describe('傳送費', () => {
  it('每個據點的傳送費寫在自己的資料上，據點數量不受限制（四個據點各有各的價格）', () => {
    const fees: Readonly<Record<string, number>> = { a: 10, b: 20, c: 30, d: 40 }
    const town = (id: string, to: string, back?: string) =>
      asSettlement(parseMap(['....'], { x: 1, y: 0 }, [], { name: id, safeZone: [{ x: 0, y: 0, width: 4, height: 1 }], portals: [...(back ? [{ at: { x: 0, y: 0 }, to: back, arrival: { x: 2, y: 0 } }] : []), { at: { x: 3, y: 0 }, to, arrival: { x: 1, y: 0 } }] }), { id, name: id, teleportFee: fees[id] ?? 0 })
    const world: World = { maps: { a: town('a', 'b'), b: town('b', 'c', 'a'), c: town('c', 'd', 'b'), d: town('d', 'd', 'c') }, start: 'a', zones: [] }

    expect(createGame({ world, random: mulberry32(1), monsterKinds: kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData }).snapshot().settlements.map(({ id, fee }) => ({ id, fee }))).toEqual([
      { id: 'a', fee: 10 },
      { id: 'b', fee: 20 },
      { id: 'c', fee: 30 },
      { id: 'd', fee: 40 },
    ])
  })
})

describe('用限時傳送道具傳送', () => {
  const charmGame = (visited?: readonly string[]) => startGame(purse(0, waystone), visited)
  const charm = (settlementId: string) => ({ type: 'teleport', settlementId, source: 'charm' }) as const

  it('免費、不必靠近傳送師：在出生點（離傳送師很遠）直接傳到乙鎮，金幣與道具都不變', () => {
    const game = charmGame()

    expect(game.dispatch(charm('beta'))).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ mapId: 'beta', player: { x: 2, y: 0 }, inventory: { gold: 0, pack: [{ item: { id: 'waystone' }, remainingMs: 60_000 }] } })
    expect(game.drainEvents().filter(event => event.type === 'teleported')).toEqual([{ type: 'teleported', at: { x: 2, y: 0 }, fromMapId: 'alpha', settlementId: 'beta', name: '乙鎮', gold: 0, source: 'charm' }])
  })

  it('不限次數：來回傳送兩趟都成功', () => {
    const game = charmGame()

    expect([game.dispatch(charm('beta')), game.dispatch(charm('alpha')), game.dispatch(charm('beta'))]).toEqual([{ ok: true }, { ok: true }, { ok: true }])
    expect(game.snapshot().mapId).toBe('beta')
  })

  it('背包沒有道具：被拒為 item-not-found（即使站在傳送師旁、金幣足夠也不能冒用道具來源）', () => {
    const game = startGame(purse(5000))
    standAt(game, 6, 0)

    expect(game.dispatch(charm('beta'))).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.snapshot()).toMatchObject({ mapId: 'alpha', inventory: { gold: 5000 } })
  })

  it('其餘條件與傳送師來源相同：據點不存在、還沒到訪、已在那個據點都被拒', () => {
    const game = charmGame(['alpha'])

    expect(game.dispatch(charm('nowhere'))).toEqual({ ok: false, reason: 'settlement-not-found' })
    expect(game.dispatch(charm('beta'))).toEqual({ ok: false, reason: 'settlement-unvisited' })
    expect(game.dispatch(charm('alpha'))).toEqual({ ok: false, reason: 'already-here' })
    expect(game.snapshot().mapId).toBe('alpha')
  })

  it('在練功地圖上也能用：怪物與鎖定清掉，回頭時怪物依進場規則滿血重生', () => {
    const game = charmGame()
    game.dispatch(charm('beta'))
    game.drainEvents()
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    const dummyHp = () => game.snapshot().monsters.find(monster => monster.id === 1)?.hp
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'attack' && event.attacker.kind === 'player'))
    expect(game.snapshot()).toMatchObject({ mapId: 'fieldA', player: { target: 1 } })
    expect(dummyHp()).toBeLessThan(40)

    game.dispatch(charm('alpha'))
    game.drainEvents()

    expect(game.snapshot()).toMatchObject({ mapId: 'alpha', monsters: [], player: { target: null } })
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().mapId).toBe('fieldA')
    expect(dummyHp()).toBe(40)
  })
})

describe('使用限時傳送道具只開清單', () => {
  it('背包使用：發出開啟傳送清單事件，道具與狀態都不變（不消耗、不傳送）', () => {
    const game = startGame(purse(0, waystone))
    const before = game.snapshot()
    game.drainEvents()

    expect(game.dispatch({ type: 'use-item', itemId: 'waystone' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'teleport-list-opened' }])
    expect(game.snapshot()).toEqual(before)
  })

  it('快捷欄使用走同一條路', () => {
    const game = startGame(purse(0, waystone))
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'item', itemId: 'waystone' } })
    game.drainEvents()

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'teleport-list-opened' }])
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'waystone' }, quantity: 1 }])
  })
})

describe('一般世界的傳送師', () => {
  it('第一個據點只有它自己：傳送清單沒有別的據點，傳到自己被拒', () => {
    const map = parseMap(['......'], { x: 0, y: 0 }, [], { name: '小鎮', safeZone: [{ x: 0, y: 0, width: 6, height: 1 }], npcs: [{ id: 'teleporter', role: 'teleporter', name: '傳送師', at: { x: 1, y: 0 } }] })
    const game = createGameWithInventory({ maps: { main: asSettlement(map, { id: 'solo', name: '孤鎮', teleportFee: 150 }) }, start: 'main', zones: [] }, purse(500))

    expect(game.snapshot().settlements).toEqual([{ id: 'solo', name: '孤鎮', visited: true, fee: 150, here: true }])
    expect(game.dispatch({ type: 'teleport', settlementId: 'solo', source: 'teleporter' })).toEqual({ ok: false, reason: 'already-here' })
  })
})
