import { describe, expect, it } from 'vitest'
import { createGame, type Game } from './game'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSaveText, serializeSave, type SaveData } from './save'
import { collectUntil, createGameWithInventory, monsterKind, scriptedRandom, testItems, testSkills, type TestGameOptions } from './test-support'
import type { World } from './world'

const row = '..........'
const died = (events: readonly GameEvent[]) => events.some(event => event.type === 'player-died')
const deathOf = (events: readonly GameEvent[]) => events.find(event => event.type === 'player-died')

/** 一擊必殺的主動怪；先攻擊（命中、傷害兩個亂數），死亡結算再取「掉不掉」「掉哪件」兩個亂數。 */
const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 1000, attackIntervalMs: 1000 })
/** 玩家站在出生點 (0, 0)，狼在 (5, 0)。 */
const arena = parseMap([row], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }])

const bare = { gold: 0, pack: [], equipment: { weapon: null, armor: null } }
const geared = { gold: 0, pack: [], equipment: { weapon: 'blade', armor: 'vest' } }

/** chance：死亡時「掉不掉裝備」的亂數；pick：掉哪一件。 */
function fight(options: TestGameOptions, inventory: SaveData['inventory'] = bare, { chance = 0.5, pick = 0.5 } = {}): Game {
  return createGameWithInventory(arena, inventory, { monsterKinds: { wolf }, random: scriptedRandom(0.5, 0.5, chance, pick), ...options })
}

/** 一直打到死，回傳過程中的事件。 */
const dieOnce = (game: Game) => collectUntil(game, died)

describe('死亡懲罰：經驗與降級', () => {
  it('扣目前等級升下一級所需經驗的 10%：3 級要 505，扣 50', () => {
    const game = fight({ character: { level: 3, exp: 100 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toEqual({
      type: 'player-died',
      expLost: 50,
      levelBefore: 3,
      levelAfter: 3,
      droppedItem: null,
      droppedName: null,
      droppedRarity: null,
      mapId: 'main',
      tile: { x: 0, y: 0 },
    })
    expect(game.snapshot().character).toMatchObject({ level: 3, exp: 50 })
  })

  it('經驗不夠扣就降一級：屬性與未分配點數不動，經驗補成上一級的差額，HP/MP 依新等級補滿', () => {
    const game = fight({ character: { level: 3, exp: 5, unspentPoints: 2 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 50, levelBefore: 3, levelAfter: 2 })
    expect(game.snapshot().character).toMatchObject({
      level: 2,
      highestLevel: 3,
      exp: 310,
      unspentPoints: 2,
      attributes: { str: 14, dex: 10, con: 12, int: 8 },
      hp: 120,
      mp: 37,
    })
  })

  it('1 級經驗不夠扣時只扣到 0，實際扣掉的量比應扣的少', () => {
    const game = fight({ character: { level: 1, exp: 1 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 1, levelBefore: 1, levelAfter: 1 })
    expect(game.snapshot().character).toMatchObject({ level: 1, exp: 0 })
  })

  it('在等級上限（15 級，經驗恆為 0）死亡：以最後一段所需經驗 23860 的 10% 計，降到 14 級', () => {
    const game = fight({ character: { level: 15, exp: 0, hp: 250 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 2386, levelBefore: 15, levelAfter: 14 })
    expect(game.snapshot().character).toMatchObject({ level: 14, highestLevel: 15, exp: 21474 })
  })

  it('死亡後在出生點復活並發出 save-due，損失才撐得過重新載入', () => {
    const game = fight({ character: { level: 3, exp: 100 } })

    const events = dieOnce(game)

    expect(events.at(-1)).toEqual({ type: 'save-due' })
    expect(game.snapshot()).toMatchObject({ mapId: 'main', player: { x: 0, y: 0 }, character: { hp: 130 } })
    expect(game.save(new Date('2026-12-14T00:00:00.000Z'))?.character).toMatchObject({ level: 3, exp: 50, highestLevel: 3 })
  })
})

describe('死亡懲罰：掉裝備', () => {
  it('機率抽中、挑中第二件（防具）：背心離身掉在死亡地點，衍生數值更新', () => {
    const game = fight({ character: { level: 3, exp: 100 } }, geared, { chance: 0.01, pick: 0.99 })
    expect(game.snapshot().character?.derived.defense).toBe(9)

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ droppedItem: 'vest', droppedName: '背心', droppedRarity: 'uncommon', mapId: 'main', tile: { x: 0, y: 0 } })
    const { inventory, character, groundItems, timeMs } = game.snapshot()
    expect(inventory.equipment.armor).toBeNull()
    expect(inventory.equipment.weapon).toMatchObject({ id: 'blade' })
    expect(character?.derived.defense).toBe(6)
    expect(groundItems).toEqual([{ id: 1, x: 0, y: 0, expiresAt: timeMs + 300_000, loot: { kind: 'item', itemId: 'vest', name: '背心', rarity: 'uncommon', quantity: 1 } }])
  })

  it('挑中第一件（武器）：長劍掉在地上，背心還穿著', () => {
    const game = fight({ character: { level: 3, exp: 100 } }, geared, { chance: 0.01, pick: 0 })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ droppedItem: 'blade', droppedName: '長劍', droppedRarity: 'rare' })
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: null, armor: { id: 'vest' } })
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([{ kind: 'item', itemId: 'blade', name: '長劍', rarity: 'rare', quantity: 1 }])
  })

  it('機率沒抽中（0.05 以上）：什麼都不掉', () => {
    const game = fight({ character: { level: 3, exp: 100 } }, geared, { chance: 0.05, pick: 0 })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ droppedItem: null })
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: { id: 'blade' }, armor: { id: 'vest' } })
    expect(game.snapshot().groundItems).toEqual([])
  })

  it('身上沒穿裝備：就算機率抽中也沒東西可掉；背包裡的東西不會掉', () => {
    const game = fight({ character: { level: 3, exp: 100 } }, { ...bare, pack: [{ itemId: 'sword', quantity: 1 }] }, { chance: 0.01, pick: 0 })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ droppedItem: null })
    expect(game.snapshot().inventory.pack.map(({ item }) => item.id)).toEqual(['sword'])
    expect(game.snapshot().groundItems).toEqual([])
  })
})

describe('休閒模式', () => {
  it('死亡不降級也不掉裝備：經驗只扣到該級起點', () => {
    const game = fight({ character: { level: 3, exp: 5 } }, geared, { chance: 0.01, pick: 0 })
    expect(game.dispatch({ type: 'set-casual-mode', enabled: true })).toEqual({ ok: true })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 5, levelBefore: 3, levelAfter: 3, droppedItem: null })
    expect(game.snapshot().character).toMatchObject({ level: 3, exp: 0, hp: 130 })
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: { id: 'blade' }, armor: { id: 'vest' } })
    expect(game.snapshot().groundItems).toEqual([])
  })

  it('經驗夠扣時照扣同樣的量（3 級 505 的 10% = 50）', () => {
    const game = fight({ character: { level: 3, exp: 100 } })
    game.dispatch({ type: 'set-casual-mode', enabled: true })

    expect(deathOf(dieOnce(game))).toMatchObject({ expLost: 50, levelAfter: 3 })
    expect(game.snapshot().character).toMatchObject({ exp: 50 })
  })

  it('set-casual-mode：建角前被拒；切換時發出 save-due，沒變就不發；快照與存檔帶著旗標', () => {
    const empty = createGame({ world: { maps: { main: arena }, start: 'main', town: 'main' }, random: mulberry32(1), monsterKinds: { wolf }, items: testItems, skills: testSkills })
    expect(empty.dispatch({ type: 'set-casual-mode', enabled: true })).toEqual({ ok: false, reason: 'no-character' })

    const game = fight({})
    expect(game.snapshot().casualMode).toBe(false)
    game.drainEvents()

    game.dispatch({ type: 'set-casual-mode', enabled: true })
    expect(game.drainEvents()).toEqual([{ type: 'save-due' }])
    game.dispatch({ type: 'set-casual-mode', enabled: true })
    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().casualMode).toBe(true)
    expect(game.save(new Date('2026-12-14T00:00:00.000Z'))?.casualMode).toBe(true)
  })
})

describe('降級後重新升級', () => {
  it('升回到過的等級不再給屬性點，升到沒到過的等級才給', () => {
    const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }, { kind: 'dummy', at: { x: 2, y: 0 } }], { safeZone: [{ x: 0, y: 0, width: 2, height: 1 }] })
    const dummy = monsterKind({ maxHp: 1, exp: 557 })
    const game = createGameWithInventory(map, bare, { monsterKinds: { wolf, dummy }, random: scriptedRandom(0.5, 0.5, 0.5, 0.5), character: { level: 3, exp: 5, unspentPoints: 2 } })
    game.dispatch({ type: 'move', to: { x: 3, y: 0 } })
    dieOnce(game)
    expect(game.snapshot().character).toMatchObject({ level: 2, highestLevel: 3, exp: 310, unspentPoints: 2 })

    game.dispatch({ type: 'attack', monsterId: 2 })
    const events = collectUntil(game, found => found.some(event => event.type === 'killed'))

    expect(events.filter(event => event.type === 'level-up')).toEqual([
      { type: 'level-up', newLevel: 3, pointsGained: 0 },
      { type: 'level-up', newLevel: 4, pointsGained: 1 },
    ])
    expect(game.snapshot().character).toMatchObject({ level: 4, highestLevel: 4, exp: 7, unspentPoints: 3 })
  })
})

describe('掉在野外的裝備', () => {
  /** 城（出生點 (0, 0)，(7, 0) 通野外）與野外（入口 (1, 0)，狼在 (5, 0)，(0, 0) 回城）。 */
  const world: World = {
    maps: {
      town: parseMap([row], { x: 0, y: 0 }, [], { name: '城', portals: [{ at: { x: 7, y: 0 }, to: 'field', arrival: { x: 1, y: 0 } }] }),
      field: parseMap([row], { x: 1, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }], { name: '野', portals: [{ at: { x: 0, y: 0 }, to: 'town', arrival: { x: 6, y: 0 } }] }),
    },
    start: 'town',
    town: 'town',
  }
  const options = { monsterKinds: { wolf }, random: scriptedRandom(0.5, 0.5, 0.01, 0.99), character: { level: 3, exp: 100 } }
  const savedAt = new Date('2026-12-14T00:00:00.000Z')

  function dieInField() {
    const game = createGameWithInventory(world, geared, options)
    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    const events = dieOnce(game)
    return { game, events }
  }

  it('在野外死亡：在城鎮復活，裝備留在野外的死亡格；回野外撿起來可以再穿上', () => {
    const { game, events } = dieInField()

    expect(deathOf(events)).toMatchObject({ droppedItem: 'vest', mapId: 'field', tile: { x: 1, y: 0 } })
    expect(game.snapshot()).toMatchObject({ mapId: 'town', player: { x: 0, y: 0 }, groundItems: [] })

    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().groundItems).toMatchObject([{ x: 1, y: 0, loot: { itemId: 'vest' } }])
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'picked-up'))
    expect(game.dispatch({ type: 'equip', itemId: 'vest' })).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ groundItems: [], character: { derived: { defense: 9 } } })
  })

  it('裝備停留 5 分鐘：差 10 毫秒時還在存檔裡，到時間就消失', () => {
    const { game } = dieInField()
    expect(game.save(savedAt)?.groundItems).toMatchObject([{ remainingMs: 300_000 }])

    game.advance(299_990)
    expect(game.save(savedAt)?.groundItems).toMatchObject([{ remainingMs: 10 }])

    expect(collectUntil(game, found => found.some(event => event.type === 'item-expired'))).toContainEqual({ type: 'item-expired', groundItemId: 1, loot: { kind: 'item', itemId: 'vest', name: '背心', rarity: 'uncommon', quantity: 1 } })
    expect(game.save(savedAt)?.groundItems).toEqual([])
  })

  it('存出再讀入（story 57）：休閒旗標、highestLevel 與野外那件裝備的剩餘時間都還在', () => {
    const { game } = dieInField()
    game.dispatch({ type: 'set-casual-mode', enabled: true })
    game.advance(100_000)

    const parsed = parseSaveText(serializeSave(game.save(savedAt) as SaveData))
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    expect(parsed.save.groundItems).toEqual([{ mapId: 'field', x: 1, y: 0, remainingMs: 200_000, loot: { kind: 'item', itemId: 'vest', quantity: 1 } }])
    const loaded = createGame({ world, random: mulberry32(1), monsterKinds: { wolf }, items: testItems, skills: testSkills, save: parsed.save })

    expect(loaded.snapshot()).toMatchObject({ casualMode: true, mapId: 'town', character: { level: 3, highestLevel: 3, exp: 50 } })
    loaded.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    collectUntil(loaded, found => found.some(event => event.type === 'map-changed'))
    expect(loaded.snapshot().groundItems).toEqual([{ id: 1, x: 1, y: 0, expiresAt: 200_000, loot: { kind: 'item', itemId: 'vest', name: '背心', rarity: 'uncommon', quantity: 1 } }])
  })
})
