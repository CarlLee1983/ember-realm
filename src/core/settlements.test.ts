import { describe, expect, it } from 'vitest'
import { createGame, type Game } from './game'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSave, serializeSave, type SaveData } from './save'
import { collectUntil, createGameWithInventory, gearData, monsterKind, noGear, saveGear, scriptedRandom, testClasses, testItems, testSkills, bossKind } from './test-support'
import { completeZones, gradedWorld, testZone, twoTownWorld } from './test-worlds'
import type { World } from './world'

const kinds = { dummy: monsterKind(), boss: bossKind() }
const savedAt = new Date('2026-12-14T00:00:00.000Z')
const bare = { gold: 0, pack: [], ...noGear }
const withScrolls = { gold: 0, pack: [{ itemId: 'scroll', quantity: 4 }], ...noGear }

const mapChanges = (events: readonly GameEvent[]) => events.filter(event => event.type === 'map-changed')
const discoveries = (events: readonly GameEvent[]) => events.filter(event => event.type === 'settlement-discovered')

/** 走到 x 格（那格是場景切換點）並等到換圖，回傳這段時間的事件。 */
function walkThrough(game: Game, x: number): readonly GameEvent[] {
  game.dispatch({ type: 'move', to: { x, y: 0 } })
  return collectUntil(game, found => found.some(event => event.type === 'map-changed'))
}

/** 存出再從存檔讀入：玩家改站在指定的地圖與格子，到訪清單可改。 */
function loadAt(world: World, place: SaveData['player'], visitedSettlements?: readonly string[], options: { monsterKinds?: typeof kinds } = {}): Game {
  const save = createGameWithInventory(world, withScrolls, { monsterKinds: kinds }).save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return createGame({ world, random: mulberry32(1), monsterKinds: options.monsterKinds ?? kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: { ...save, player: place, ...(visitedSettlements ? { visitedSettlements: [...visitedSettlements] } : {}) } })
}

describe('到訪的據點', () => {
  it('新遊戲只有第一個據點到訪：快照列出據點、所在區為空、綁定第一個據點，沒有發現事件', () => {
    const game = createGameWithInventory(twoTownWorld(), bare, { monsterKinds: kinds })

    expect(game.snapshot()).toMatchObject({
      mapId: 'alpha',
      settlements: [
        { id: 'alpha', name: '甲鎮', visited: true, here: true },
        { id: 'beta', name: '乙鎮', visited: false, here: false },
      ],
      zone: null,
      boundSettlement: 'alpha',
    })
    expect(game.drainEvents().filter(event => event.type === 'settlement-discovered')).toEqual([])
    expect(game.save(savedAt)?.visitedSettlements).toEqual(['alpha'])
  })

  it('走進第二個據點：發出發現據點與存檔事件各一次；離開再走進來不再發', () => {
    const game = createGameWithInventory(twoTownWorld(), bare, { monsterKinds: kinds })
    walkThrough(game, 9)
    game.drainEvents()

    const arrival = walkThrough(game, 11)

    expect(game.snapshot().mapId).toBe('beta')
    expect(arrival.slice(-3)).toEqual([{ type: 'map-changed', mapId: 'beta', name: '乙鎮' }, { type: 'settlement-discovered', settlementId: 'beta', name: '乙鎮' }, { type: 'save-due' }])
    expect(game.snapshot().settlements.map(({ id, visited, here }) => ({ id, visited, here }))).toEqual([{ id: 'alpha', visited: true, here: false }, { id: 'beta', visited: true, here: true }])
    expect(game.save(savedAt)?.visitedSettlements).toEqual(['alpha', 'beta'])

    walkThrough(game, 0)
    const again = walkThrough(game, 11)
    expect(discoveries(again)).toEqual([])
    expect(mapChanges(again)).toHaveLength(1)
  })

  it('走回第一個據點不發現事件，因為它一開始就到訪', () => {
    const game = createGameWithInventory(twoTownWorld(), bare, { monsterKinds: kinds })
    walkThrough(game, 9)
    game.drainEvents()

    const back = walkThrough(game, 0)

    expect(game.snapshot().mapId).toBe('alpha')
    expect(discoveries(back)).toEqual([])
  })
})

describe('回城卷軸去所在練功區綁定的據點', () => {
  it('在甲野用回城卷軸回甲鎮的出生點，在乙野用回乙鎮的出生點（兩個據點都不是同一張地圖）', () => {
    const inFieldA = loadAt(twoTownWorld(), { mapId: 'fieldA', x: 4, y: 0 })
    const inFieldB = loadAt(twoTownWorld(), { mapId: 'fieldB', x: 4, y: 0 }, ['alpha', 'beta'])

    expect(inFieldA.dispatch({ type: 'use-item', itemId: 'scroll' })).toEqual({ ok: true })
    expect(inFieldB.dispatch({ type: 'use-item', itemId: 'scroll' })).toEqual({ ok: true })

    expect(inFieldA.snapshot()).toMatchObject({ mapId: 'alpha', player: { x: 2, y: 0 }, boundSettlement: 'alpha' })
    expect(inFieldB.snapshot()).toMatchObject({ mapId: 'beta', player: { x: 2, y: 0 }, boundSettlement: 'beta' })
    expect(inFieldB.drainEvents().filter(event => event.type === 'map-changed' || event.type === 'returned-to-settlement')).toEqual([{ type: 'map-changed', mapId: 'beta', name: '乙鎮' }, { type: 'returned-to-settlement', at: { x: 2, y: 0 } }])
  })

  it('已經在綁定的據點地圖時，只是回到出生點並解除鎖定，不換地圖', () => {
    const game = loadAt(twoTownWorld(), { mapId: 'beta', x: 7, y: 0 }, ['alpha', 'beta'])
    game.dispatch({ type: 'move', to: { x: 8, y: 0 } })

    expect(game.dispatch({ type: 'use-item', itemId: 'scroll' })).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ mapId: 'beta', player: { x: 2, y: 0, destination: null } })
    expect(mapChanges(game.drainEvents())).toEqual([])
  })
})

describe('死亡重生去綁定的據點', () => {
  /** 兩張野外的木樁換成一擊必殺的主動怪。 */
  const killers = { dummy: monsterKind({ behaviour: 'aggressive', sightRange: 8, attack: 5000, attackIntervalMs: 1000 }), boss: bossKind() }
  const dieAt = (mapId: string) => {
    const game = loadAt(twoTownWorld(), { mapId, x: 1, y: 0 }, ['alpha', 'beta'], { monsterKinds: killers })
    return { game, events: collectUntil(game, found => found.some(event => event.type === 'player-died')) }
  }

  it('死在甲野在甲鎮重生；死在乙野（危險區）在乙鎮重生', () => {
    const inA = dieAt('fieldA')
    const inB = dieAt('fieldB')

    expect(inA.events.find(event => event.type === 'player-died')).toMatchObject({ mapId: 'fieldA', grade: 'normal' })
    expect(inA.game.snapshot()).toMatchObject({ mapId: 'alpha', player: { x: 2, y: 0 } })
    expect(inB.events.find(event => event.type === 'player-died')).toMatchObject({ mapId: 'fieldB', grade: 'danger' })
    expect(inB.game.snapshot()).toMatchObject({ mapId: 'beta', player: { x: 2, y: 0 } })
  })
})

describe('存檔裡的到訪清單與位置', () => {
  it('存出再讀入：到訪清單與所在的據點都原樣回來', () => {
    const game = createGameWithInventory(twoTownWorld(), bare, { monsterKinds: kinds })
    walkThrough(game, 9)
    walkThrough(game, 11)
    const save = game.save(savedAt)
    if (!save) throw new Error('已建角的遊戲應該能存檔')
    const parsed = parseSave(JSON.parse(serializeSave(save)), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')

    const loaded = createGame({ world: twoTownWorld(), random: mulberry32(1), monsterKinds: kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(parsed.save.visitedSettlements).toEqual(['alpha', 'beta'])
    expect(loaded.snapshot().settlements.map(({ id, visited }) => ({ id, visited }))).toEqual([{ id: 'alpha', visited: true }, { id: 'beta', visited: true }])
    expect(loaded.save(savedAt)).toEqual(save)
  })

  it('資料表沒有的據點載入時丟掉，重複的只留一個', () => {
    const game = loadAt(twoTownWorld(), { mapId: 'alpha', x: 2, y: 0 }, ['gone', 'alpha', 'alpha'])

    expect(game.save(savedAt)?.visitedSettlements).toEqual(['alpha'])
  })

  it('玩家站在據點地圖而清單沒有它：補進清單，不發發現事件', () => {
    const game = loadAt(twoTownWorld(), { mapId: 'beta', x: 2, y: 0 }, ['alpha'])

    expect(game.snapshot().settlements.map(({ id, visited }) => ({ id, visited }))).toEqual([{ id: 'alpha', visited: true }, { id: 'beta', visited: true }])
    expect(game.drainEvents().filter(event => event.type === 'settlement-discovered')).toEqual([])
  })

  it('存檔的地圖不存在或那格走不到：回到第一個據點的出生點（不是存檔所在區綁定的據點）', () => {
    expect(loadAt(twoTownWorld(), { mapId: 'gone', x: 3, y: 0 }, ['alpha', 'beta']).snapshot()).toMatchObject({ mapId: 'alpha', player: { x: 2, y: 0 } })
    expect(loadAt(twoTownWorld(), { mapId: 'fieldB', x: 40, y: 0 }, ['alpha', 'beta']).snapshot()).toMatchObject({ mapId: 'alpha', player: { x: 2, y: 0 } })
  })

  it('版本 6 的存檔被拒為 unsupported-version', () => {
    const save = createGameWithInventory(twoTownWorld(), bare, { monsterKinds: kinds }).save(savedAt)
    expect(parseSave({ ...save, version: 6 }, testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(parseSave({ ...save, visitedSettlements: undefined }, testClasses, saveGear)).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'visitedSettlements' })
  })
})

describe('倉庫在所有據點共用', () => {
  it('在甲鎮存的東西，到乙鎮領得出來', () => {
    const game = createGameWithInventory(twoTownWorld(), { gold: 100, pack: [{ itemId: 'potion', quantity: 3 }], ...noGear }, { monsterKinds: kinds })
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(2000)
    expect(game.dispatch({ type: 'deposit', itemId: 'potion', quantity: 3 })).toEqual({ ok: true })

    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    walkThrough(game, 11)
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(2000)

    expect(game.snapshot()).toMatchObject({ mapId: 'beta', storage: [{ item: { id: 'potion' }, quantity: 3 }] })
    expect(game.dispatch({ type: 'withdraw', itemId: 'potion', quantity: 3 })).toEqual({ ok: true })
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'potion' }, quantity: 3 }])
  })
})

describe('練功區', () => {
  /** 家（兩格據點）加一張 20 格寬的野外，x 0–9 是區 low（一般）、x 10–19 是區 high（危險）；兩個區共用同一張地圖。 */
  const sharedWorld = (): World => {
    const field = parseMap(['....................'], { x: 0, y: 0 }, [], { name: '野外', portals: [{ at: { x: 0, y: 0 }, to: 'home', arrival: { x: 0, y: 0 } }] })
    const base = gradedWorld(field, 'normal')
    const maps = { ...base.maps, main: { ...field, entrance: field.spawn, portals: [{ at: { x: 19, y: 0 }, to: 'home', arrival: { x: 0, y: 0 } }] } }
    return completeZones({
      ...base,
      maps,
      zones: [
        testZone('main', 'home', { id: 'low', name: '低區', levels: { from: 1, to: 5 }, maps: [{ mapId: 'main', rect: { x: 0, y: 0, width: 10, height: 1 } }] }),
        testZone('main', 'home', { id: 'high', name: '高區', levels: { from: 5, to: 10 }, deathGrade: 'danger', maps: [{ mapId: 'main', rect: { x: 10, y: 0, width: 10, height: 1 } }] }),
      ],
    })
  }

  it('進入練功區發出區進入事件（區名與等級段）；在共用地圖上跨過區域矩形的邊界，快照的區與死亡分級跟著換', () => {
    const game = createGameWithInventory(twoTownWorld(), bare, { monsterKinds: kinds })
    const entered = walkThrough(game, 9)

    expect(entered.filter(event => event.type === 'zone-entered')).toEqual([{ type: 'zone-entered', zoneId: 'zone-a', name: '甲野區', from: 1, to: 5 }])
    expect(game.snapshot()).toMatchObject({ zone: { id: 'zone-a', name: '甲野區', levels: { from: 1, to: 5 } }, deathGrade: 'normal' })
    const backHome = walkThrough(game, 0)
    expect(backHome.filter(event => event.type === 'zone-entered')).toEqual([])
    expect(game.snapshot().zone).toBeNull()

    const shared = createGameWithInventory(sharedWorld(), bare, { monsterKinds: kinds })
    expect(shared.snapshot()).toMatchObject({ zone: { id: 'low' }, deathGrade: 'normal' })
    shared.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    shared.advance(4000)
    expect(shared.snapshot()).toMatchObject({ zone: { id: 'low' }, deathGrade: 'normal' })
    expect(shared.drainEvents().filter(event => event.type === 'zone-entered')).toEqual([])

    shared.dispatch({ type: 'move', to: { x: 10, y: 0 } })
    const crossed = collectUntil(shared, found => found.some(event => event.type === 'zone-entered'))

    expect(crossed.filter(event => event.type === 'zone-entered')).toEqual([{ type: 'zone-entered', zoneId: 'high', name: '高區', from: 5, to: 10 }])
    expect(shared.snapshot()).toMatchObject({ zone: { id: 'high', name: '高區', levels: { from: 5, to: 10 } }, deathGrade: 'danger', boundSettlement: 'home' })
  })
})
