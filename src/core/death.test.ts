import { describe, expect, it } from 'vitest'
import { deathRules } from '../data/death'
import { createGame, type Game } from './game'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSaveText, serializeSave, type SaveData } from './save'
import { experienceCurve } from './experience'
import { collectUntil, createGameWithInventory, monsterKind, noGear, scriptedRandom, singleMapWorld, testItems, testSkills, type InventoryFixture, type TestGameOptions, saveGear, testClasses, gearData, wearing, bossKind } from './test-support'
import { completeZones, gradedWorld, testZone } from './test-worlds'
import type { World } from './world'

const row = '..........'
const died = (events: readonly GameEvent[]) => events.some(event => event.type === 'player-died')
const deathOf = (events: readonly GameEvent[]) => events.find(event => event.type === 'player-died')

/** 一擊必殺的主動怪；先攻擊（命中、傷害兩個亂數），死亡結算再取「掉不掉」「掉哪件」兩個亂數。 */
const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 1000, attackIntervalMs: 1000 })
/** 玩家站在出生點 (0, 0)，狼在 (5, 0)。 */
const arena = parseMap([row], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }])

const bare = { gold: 0, pack: [], ...noGear }
const geared = { gold: 0, pack: [], ...wearing({ weapon: 'blade', body: 'vest' }) }

/** chance：死亡時「掉不掉裝備」的亂數；pick：掉哪一件。 */
function fight(options: TestGameOptions, inventory: InventoryFixture = bare, { chance = 0.5, pick = 0.5 } = {}): Game {
  return createGameWithInventory(arena, inventory, { monsterKinds: { wolf }, random: scriptedRandom(0.5, 0.5, chance, pick), ...options })
}

/** 一直打到死，回傳過程中的事件。 */
const dieOnce = (game: Game) => collectUntil(game, died)

describe('死亡懲罰：經驗與降級', () => {
  it('一般區扣目前等級升下一級所需經驗的 10%：11 級要 13,970，扣 1,397', () => {
    const game = fight({ character: { level: 11, exp: 5000 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toEqual({
      type: 'player-died',
      expLost: 1397,
      satietyLost: 100,
      levelBefore: 11,
      levelAfter: 11,
      dropped: null,
      grade: 'normal',
      recordId: 1,
      mapId: 'main',
      tile: { x: 0, y: 0 },
    })
    expect(game.snapshot().character).toMatchObject({ level: 11, exp: 3603 })
  })

  it('經驗不夠扣就降一級：屬性與未分配點數不動，經驗補成上一級的差額，HP/MP 依新等級補滿', () => {
    const game = fight({ character: { level: 11, exp: 5, unspentPoints: 2 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 1397, levelBefore: 11, levelAfter: 10 })
    expect(game.snapshot().character).toMatchObject({
      level: 10,
      highestLevel: 11,
      exp: 9784,
      unspentPoints: 2,
      attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 },
      hp: 200,
      mp: 61,
    })
  })

  it('1 級經驗不夠扣時只扣到 0，實際扣掉的量比應扣的少（豁免等級降為 0 才會扣）', () => {
    const game = fight({ character: { level: 1, exp: 1 }, deathRules: { ...deathRules, exemptLevel: 0 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 1, levelBefore: 1, levelAfter: 1 })
    expect(game.snapshot().character).toMatchObject({ level: 1, exp: 0 })
  })

  it('在等級上限（99 級，經驗恆為 0）死亡：以最後一段所需經驗 611,816,384 的 10% 計，降到 98 級', () => {
    const game = fight({ character: { level: 99, exp: 0, hp: 110 } })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 61_181_638, levelBefore: 99, levelAfter: 98 })
    expect(game.snapshot().character).toMatchObject({ level: 98, highestLevel: 99, exp: 550_634_746 })
  })

  it('死亡後在出生點復活並發出 save-due，損失才撐得過重新載入', () => {
    const game = fight({ character: { level: 11, exp: 5000 } })

    const events = dieOnce(game)

    expect(events.at(-1)).toEqual({ type: 'save-due' })
    expect(game.snapshot()).toMatchObject({ mapId: 'main', player: { x: 0, y: 0 }, character: { hp: 210 } })
    expect(game.save(new Date('2026-12-14T00:00:00.000Z'))?.character).toMatchObject({ level: 11, exp: 3603, highestLevel: 11 })
  })
})

describe('死亡懲罰：掉裝備', () => {
  it('機率抽中、挑中第二件（防具）：背心離身掉在死亡地點，衍生數值更新', () => {
    const game = fight({ character: { level: 11, exp: 5000 } }, geared, { chance: 0.01, pick: 0.99 })
    expect(game.snapshot().character?.derived.defense).toBe(9)

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ dropped: { itemId: 'vest', name: '背心', rarity: 'uncommon', enhancement: 0 }, mapId: 'main', tile: { x: 0, y: 0 } })
    const { inventory, character, groundItems, timeMs } = game.snapshot()
    expect(inventory.equipment.body).toEqual([null])
    expect(inventory.equipment.weapon).toMatchObject([{ id: 'blade' }])
    expect(character?.derived.defense).toBe(6)
    expect(groundItems).toEqual([{ id: 1, x: 0, y: 0, expiresAt: timeMs + 300_000, loot: { kind: 'item', itemId: 'vest', name: '背心', rarity: 'uncommon', enhancement: 0, quantity: 1 } }])
  })

  it('挑中第一件（武器）：長劍掉在地上，背心還穿著', () => {
    const game = fight({ character: { level: 11, exp: 5000 } }, geared, { chance: 0.01, pick: 0 })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ dropped: { itemId: 'blade', name: '長劍', rarity: 'rare', enhancement: 0 } })
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: [null], body: [{ id: 'vest' }] })
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([{ kind: 'item', itemId: 'blade', name: '長劍', rarity: 'rare', enhancement: 0, quantity: 1 }])
  })

  it('掉出的裝備保留強化階：事件與地上道具都帶它，撿回後仍是原階', () => {
    const enhanced = { gold: 0, pack: [], ...wearing({ weapon: { itemId: 'blade', enhancement: 4 }, body: 'vest' }) }
    const game = fight({ character: { level: 11, exp: 5000 } }, enhanced, { chance: 0.01, pick: 0 })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ dropped: { itemId: 'blade', name: '長劍', rarity: 'rare', enhancement: 4 } })
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([{ kind: 'item', itemId: 'blade', name: '長劍', rarity: 'rare', enhancement: 4, quantity: 1 }])
    expect(game.snapshot().character?.derived.meleeDamage).toBe(15)
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'picked-up'))
    expect(game.snapshot().inventory.pack.map(({ item }) => [item.id, item.enhancement])).toEqual([['blade', 4]])
    expect(game.snapshot().inventory.pack[0]?.item.bonuses).toEqual({ weaponAttack: 13, weaponHit: 2 })
  })

  it('機率沒抽中（0.05 以上）：什麼都不掉', () => {
    const game = fight({ character: { level: 11, exp: 5000 } }, geared, { chance: 0.05, pick: 0 })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ dropped: null })
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: [{ id: 'blade' }], body: [{ id: 'vest' }] })
    expect(game.snapshot().groundItems).toEqual([])
  })

  it('身上沒穿裝備：就算機率抽中也沒東西可掉；背包裡的東西不會掉', () => {
    const game = fight({ character: { level: 11, exp: 5000 } }, { ...bare, pack: [{ itemId: 'sword', quantity: 1 }] }, { chance: 0.01, pick: 0 })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ dropped: null })
    expect(game.snapshot().inventory.pack.map(({ item }) => item.id)).toEqual(['sword'])
    expect(game.snapshot().groundItems).toEqual([])
  })
})

describe('死亡懲罰：掉裝備的抽選範圍', () => {
  it('戒指兩格各算一件、彈藥欄不參與：只穿兩枚戒指與一疊箭時，抽中的一定是戒指，箭留在彈藥欄', () => {
    const worn = { gold: 0, pack: [], ...wearing({ ring: ['ringA', 'ringB'] }, { itemId: 'arrow', quantity: 40 }) }
    const second = fight({ character: { level: 11, exp: 5000 } }, worn, { chance: 0.01, pick: 0.99 })

    const events = dieOnce(second)

    expect(deathOf(events)).toMatchObject({ dropped: { itemId: 'ringB' } })
    expect(second.snapshot().inventory).toMatchObject({ equipment: { ring: [{ id: 'ringA' }, null] }, ammo: { item: { id: 'arrow' }, quantity: 40 } })
  })

  it('十格都穿滿也一樣：抽選的範圍是所有欄位的每一格', () => {
    const full = { gold: 0, pack: [], ...wearing({ weapon: 'blade', offhand: 'buckler', head: 'cap', body: 'vest', hands: 'gloves', feet: 'boots', cloak: 'cloak', necklace: 'charm', ring: ['ringA', 'ringB'] }) }
    const picked = (pick: number) => {
      const death = deathOf(dieOnce(fight({ character: { level: 11, exp: 5000 } }, full, { chance: 0.01, pick })))
      return death?.type === 'player-died' ? death.dropped?.itemId : undefined
    }
    expect([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.99].map(picked)).toEqual(['blade', 'buckler', 'cap', 'vest', 'gloves', 'boots', 'cloak', 'charm', 'ringA', 'ringB'])
  })
})

describe('休閒模式', () => {
  it('死亡不降級也不掉裝備：經驗只扣到該級起點', () => {
    const game = fight({ character: { level: 11, exp: 5 } }, geared, { chance: 0.01, pick: 0 })
    expect(game.dispatch({ type: 'set-casual-mode', enabled: true })).toEqual({ ok: true })

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 5, levelBefore: 11, levelAfter: 11, dropped: null })
    expect(game.snapshot().character).toMatchObject({ level: 11, exp: 0, hp: 210 })
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: [{ id: 'blade' }], body: [{ id: 'vest' }] })
    expect(game.snapshot().groundItems).toEqual([])
  })

  it('經驗夠扣時照扣同樣的量（11 級 13,970 的 10% = 1,397）', () => {
    const game = fight({ character: { level: 11, exp: 5000 } })
    game.dispatch({ type: 'set-casual-mode', enabled: true })

    expect(deathOf(dieOnce(game))).toMatchObject({ expLost: 1397, levelAfter: 11 })
    expect(game.snapshot().character).toMatchObject({ exp: 3603 })
  })

  it('set-casual-mode：建角前被拒；切換時發出 save-due，沒變就不發；快照與存檔帶著旗標', () => {
    const empty = createGame({ world: singleMapWorld(arena), random: mulberry32(1), monsterKinds: { wolf }, items: testItems, skills: testSkills, classes: testClasses, ...gearData })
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
  it('升回到過的等級不再給屬性點，升到沒到過的等級才給（給點從 30 級起）', () => {
    const [cost30, cost31] = [experienceCurve[29] ?? 0, experienceCurve[30] ?? 0]
    const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }, { kind: 'dummy', at: { x: 2, y: 0 } }], { safeZone: [{ x: 0, y: 0, width: 2, height: 1 }] })
    const afterDeathExp = cost30 + 5 - Math.floor(cost31 / 10)
    const dummy = monsterKind({ maxHp: 1, exp: cost30 - afterDeathExp + cost31 + 7 })
    const game = createGameWithInventory(map, bare, { monsterKinds: { wolf, dummy }, random: scriptedRandom(0.5, 0.5, 0.5, 0.5), character: { level: 31, highestLevel: 31, exp: 5, unspentPoints: 2 } })
    game.dispatch({ type: 'move', to: { x: 3, y: 0 } })
    dieOnce(game)
    expect(game.snapshot().character).toMatchObject({ level: 30, highestLevel: 31, exp: afterDeathExp, unspentPoints: 2 })

    game.dispatch({ type: 'attack', monsterId: 2 })
    const events = collectUntil(game, found => found.some(event => event.type === 'killed'))

    expect(events.filter(event => event.type === 'level-up')).toEqual([
      { type: 'level-up', newLevel: 31, pointsGained: 0 },
      { type: 'level-up', newLevel: 32, pointsGained: 1 },
    ])
    expect(game.snapshot().character).toMatchObject({ level: 32, highestLevel: 32, exp: 7, unspentPoints: 3 })
  })
})

describe('掉在野外的裝備', () => {
  /** 城（出生點 (0, 0)，(7, 0) 通野外）與野外（入口 (1, 0)，狼在 (5, 0)，(0, 0) 回城）。 */
  const world: World = completeZones({
    maps: {
      town: parseMap([row], { x: 0, y: 0 }, [], { name: '城', settlement: { id: 'home', name: '城', teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 10, height: 1 }], portals: [{ at: { x: 7, y: 0 }, to: 'field', arrival: { x: 1, y: 0 } }] }),
      field: parseMap([row], { x: 1, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }], { name: '野', entrance: { x: 1, y: 0 }, portals: [{ at: { x: 0, y: 0 }, to: 'town', arrival: { x: 6, y: 0 } }] }),
    },
    start: 'town',
    zones: [testZone('field', 'home')],
  })
  const options = { monsterKinds: { wolf, boss: bossKind() }, random: scriptedRandom(0.5, 0.5, 0.01, 0.99), character: { level: 11, exp: 5000 } }
  const savedAt = new Date('2026-12-14T00:00:00.000Z')

  function dieInField() {
    const game = createGameWithInventory(world, geared, options)
    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    const events = dieOnce(game)
    return { game, events }
  }

  it('在野外死亡：在城鎮復活，裝備留在野外的死亡格；回野外撿起來可以再穿上', () => {
    const { game, events } = dieInField()

    expect(deathOf(events)).toMatchObject({ dropped: { itemId: 'vest', name: '背心', rarity: 'uncommon', enhancement: 0 }, mapId: 'field', tile: { x: 1, y: 0 } })
    expect(game.snapshot()).toMatchObject({ mapId: 'town', player: { x: 0, y: 0 }, groundItems: [] })

    game.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().groundItems).toMatchObject([{ x: 1, y: 0, loot: { itemId: 'vest' } }])
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'picked-up'))
    expect(game.dispatch({ type: 'equip', itemId: 'vest', slot: 'body' })).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ groundItems: [], character: { derived: { defense: 9 } } })
  })

  it('裝備停留 5 分鐘：差 10 毫秒時還在存檔裡，到時間就消失', () => {
    const { game } = dieInField()
    expect(game.save(savedAt)?.groundItems).toMatchObject([{ remainingMs: 300_000 }])

    game.advance(299_990)
    expect(game.save(savedAt)?.groundItems).toMatchObject([{ remainingMs: 10 }])

    expect(collectUntil(game, found => found.some(event => event.type === 'item-expired'))).toContainEqual({ type: 'item-expired', groundItemId: 1, loot: { kind: 'item', itemId: 'vest', name: '背心', rarity: 'uncommon', enhancement: 0, quantity: 1 } })
    expect(game.save(savedAt)?.groundItems).toEqual([])
  })

  it('存出再讀入（story 57）：休閒旗標、highestLevel 與野外那件裝備的剩餘時間都還在', () => {
    const { game } = dieInField()
    game.dispatch({ type: 'set-casual-mode', enabled: true })
    game.advance(100_000)

    const parsed = parseSaveText(serializeSave(game.save(savedAt) as SaveData), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    expect(parsed.save.groundItems).toEqual([{ mapId: 'field', x: 1, y: 0, remainingMs: 200_000, loot: { kind: 'item', itemId: 'vest', enhancement: 0, quantity: 1 } }])
    const loaded = createGame({ world, random: mulberry32(1), monsterKinds: { wolf, boss: bossKind() }, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(loaded.snapshot()).toMatchObject({ casualMode: true, mapId: 'town', character: { level: 11, highestLevel: 11, exp: 3603 } })
    loaded.dispatch({ type: 'move', to: { x: 7, y: 0 } })
    collectUntil(loaded, found => found.some(event => event.type === 'map-changed'))
    expect(loaded.snapshot().groundItems).toEqual([{ id: 1, x: 1, y: 0, expiresAt: 200_000, loot: { kind: 'item', itemId: 'vest', name: '背心', rarity: 'uncommon', enhancement: 0, quantity: 1 } }])
  })
})

describe('死亡分級', () => {
  const snapshotAt = (grade: 'safe' | 'normal' | 'danger', safeZone: { x: number; y: number; width: number; height: number }[] = []) =>
    gradedWorld(parseMap([row], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }], { safeZone }), grade)
  const loss = (place: Parameters<typeof createGameWithInventory>[0], character = { level: 11, exp: 5000 }, inventory = geared) => {
    const game = createGameWithInventory(place, inventory, { monsterKinds: { wolf, boss: bossKind() }, random: scriptedRandom(0.5, 0.5, 0.01, 0), character })
    const events = dieOnce(game)
    return { game, death: deathOf(events) }
  }

  it('一般區是基準、危險區的經驗損失與掉裝機率都乘 2、安全區什麼都不損失', () => {
    expect(loss(snapshotAt('normal')).death).toMatchObject({ grade: 'normal', expLost: 1397, dropped: { itemId: 'blade' } })
    expect(loss(snapshotAt('danger')).death).toMatchObject({ grade: 'danger', expLost: 2794, dropped: { itemId: 'blade' } })
    expect(loss(snapshotAt('safe')).death).toMatchObject({ grade: 'safe', expLost: 0, dropped: null })
  })

  it('危險區的掉裝機率是一般區的兩倍：亂數 0.07 在一般區（5%）不掉、在危險區（10%）掉', () => {
    const dropAt = (grade: 'normal' | 'danger') => {
      const game = createGameWithInventory(snapshotAt(grade), geared, { monsterKinds: { wolf, boss: bossKind() }, random: scriptedRandom(0.5, 0.5, 0.07, 0), character: { level: 11, exp: 5000 } })
      return deathOf(dieOnce(game))
    }
    expect(dropAt('normal')).toMatchObject({ dropped: null })
    expect(dropAt('danger')).toMatchObject({ dropped: { itemId: 'blade' } })
  })

  it('死在安全區矩形內視為安全，即使地圖是危險：快照的分級也隨位置變化', () => {
    const map = snapshotAt('danger', [{ x: 0, y: 0, width: 3, height: 1 }])
    const game = createGameWithInventory(map, geared, { monsterKinds: { wolf, boss: bossKind() }, random: scriptedRandom(0.5, 0.5, 0.01, 0), character: { level: 11, exp: 5000 } })
    expect(game.snapshot().deathGrade).toBe('safe')
    game.dispatch({ type: 'move', to: { x: 3, y: 0 } })
    collectUntil(game, () => game.snapshot().player.x >= 3)
    expect(game.snapshot().deathGrade).toBe('danger')
  })

  it('沒有指定分級的地圖是一般區', () => {
    const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }])
    expect(loss(map).death).toMatchObject({ grade: 'normal', expLost: 1397 })
  })

  it('死亡分級不在規則表裡：建立遊戲就丟例外', () => {
    const small = { ...deathRules, grades: { ...deathRules.grades } } as { grades: Record<string, unknown> }
    delete small.grades.danger
    expect(() => createGameWithInventory(snapshotAt('danger'), bare, { monsterKinds: { wolf, boss: bossKind() }, deathRules: small as typeof deathRules })).toThrow('死亡分級不合法')
  })

  it('掉裝機率相乘後夾在 1：基準機率 0.6 乘危險區 2 仍是必掉，亂數序列不變', () => {
    const rules = { ...deathRules, gearDropChance: 0.6 }
    const game = createGameWithInventory(snapshotAt('danger'), geared, { monsterKinds: { wolf, boss: bossKind() }, random: scriptedRandom(0.5, 0.5, 0.999, 0), character: { level: 11, exp: 5000 }, deathRules: rules })
    expect(deathOf(dieOnce(game))).toMatchObject({ dropped: { itemId: 'blade' } })
  })
})

describe('低等級豁免', () => {
  it('10 級（含）死亡不扣經驗、不掉裝備，亂數照取：下一次死亡的亂數序列不位移', () => {
    const game = fight({ character: { level: 10, exp: 5000 } }, geared, { chance: 0.01, pick: 0 })
    expect(deathOf(dieOnce(game))).toMatchObject({ expLost: 0, levelBefore: 10, levelAfter: 10, dropped: null })
    expect(game.snapshot().character).toMatchObject({ level: 10, exp: 5000 })
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: [{ id: 'blade' }], body: [{ id: 'vest' }] })
  })

  it('11 級開始生效', () => {
    const game = fight({ character: { level: 11, exp: 5000 } }, geared, { chance: 0.01, pick: 0 })
    expect(deathOf(dieOnce(game))).toMatchObject({ expLost: 1397, dropped: { itemId: 'blade' } })
  })

  it('休閒模式在豁免等級同樣沒有損失', () => {
    const game = fight({ character: { level: 10, exp: 5000 } })
    game.dispatch({ type: 'set-casual-mode', enabled: true })
    expect(deathOf(dieOnce(game))).toMatchObject({ expLost: 0 })
  })
})

describe('重生清狀態', () => {
  it('死亡重生時身上的增益清掉（死在增益還沒到期之前）', () => {
    const game = fight({ character: { level: 11, exp: 5000, mp: 40 }, learned: ['rally'] })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'rally' } })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    expect(game.snapshot().buffs).toHaveLength(1)

    dieOnce(game)

    expect(game.snapshot().timeMs).toBeLessThan(3000)
    expect(game.snapshot().buffs).toEqual([])
  })
})
