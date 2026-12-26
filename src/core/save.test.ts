import { describe, expect, it } from 'vitest'
import { experienceCurve } from '../core/experience'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { parseSave, parseSaveText, saveVersion, serializeSave, type SaveData } from './save'
import { collectUntil, createGameWithCharacter, createGameWithInventory, createTestGame, monsterKind, scriptedRandom, noGear, singleMapWorld, testItems, testSkills, saveGear, testClasses, gearData, wearing } from './test-support'
import { mulberry32 } from './random'
const [toLevel2] = experienceCurve
const savedAt = new Date('2026-12-14T03:04:05.000Z')
const row = '..........'
const killed = (events: readonly { type: string }[]) => events.some(event => event.type === 'killed')

function fightGame(exp: number): Game {
  const map = parseMap([row, row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 5, y: 1 } }])
  return createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind({ exp, attack: 20, attackIntervalMs: 500 }) }, random: scriptedRandom(0.5, 0.5) })
}

function killFirst(game: Game) {
  game.dispatch({ type: 'attack', monsterId: 1 })
  return collectUntil(game, killed)
}

/** 通過驗證的存檔；測試改單一欄位時由這裡複製出來。 */
function validSave(): SaveData {
  const game = createGameWithCharacter(parseMap([row], { x: 3, y: 0 }))
  const save = game.save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

describe('存出', () => {
  it('建角前沒有東西可存', () => {
    expect(createTestGame(parseMap([row], { x: 0, y: 0 })).save(savedAt)).toBeNull()
  })

  it('存檔帶版本號、存檔時間、角色全部狀態與玩家所在格', () => {
    const game = createGameWithCharacter(parseMap([row], { x: 3, y: 0 }))

    expect(game.save(savedAt)).toEqual({
      version: saveVersion,
      experienceCurveVersion: 2,
      dungeonLayoutVersion: 2,
      continentLayoutVersion: 1,
      mineLayoutVersion: 1,
      templeLayoutVersion: 1,
      sluiceLayoutVersion: 1,
      towerLayoutVersion: 1,
      savedAt: '2026-12-14T03:04:05.000Z',
      resumeEffects: { buffs: [], cooldowns: [] },
      character: { name: '艾倫', gender: 'male', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
      player: { mapId: 'main', x: 3, y: 0 },
      inventory: { gold: 0, pack: [], equipment: { weapon: [null], offhand: [null], head: [null], body: [null], hands: [null], feet: [null], cloak: [null], necklace: [null], ring: [null, null] }, ammo: null },
      groundItems: [],
      visitedSettlements: ['home'],
      bossRespawns: {},
      quests: {},
      storage: [],
      hotbar: Array.from({ length: 16 }, () => null),
      companions: [],
      form: null,
      learnedSkills: ['smash', 'rally'],
      casualMode: false,
      muted: false,
      rates: { exp: 1, gold: 1, drop: 1 },
    })
  })

  it('走到一半存檔，位置記在最近的格子', () => {
    const game = createGameWithCharacter(parseMap([row], { x: 0, y: 0 }))
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(250)

    expect(game.save(savedAt)?.player).toEqual({ mapId: 'main', x: 1, y: 0 })
  })
})

describe('存檔時機', () => {
  it('升級時發出 save-due，沒升級的擊殺不發', () => {
    const levelsUp = fightGame(toLevel2 + 5)
    const noLevelUp = fightGame(toLevel2 - 1)

    expect(killFirst(levelsUp).filter(event => event.type === 'save-due')).toEqual([{ type: 'save-due' }])
    expect(killFirst(noLevelUp).filter(event => event.type === 'save-due')).toEqual([])
  })
})

describe('v8 經驗曲線換算', () => {
  it.each([
    [1, 1499, 1499],
    [49, 14_005_075, 14_005_075],
    [50, 14_705_328, 58_821_312],
    [69, 18_579_817, 74_319_268],
    [70, 39_017_616, 156_070_464],
  ])('舊 %i 級存檔保留進度與角色權益，續玩再存不重複換算', (level, exp, converted) => {
    const save = validSave()
    delete save.experienceCurveVersion
    const character = { ...save.character, level, exp, highestLevel: level + 1, unspentPoints: 1, hp: 80, mp: 13 }
    const old = { ...save, character, inventory: { ...save.inventory, gold: 2345 } }
    const parsed = parseSaveText(JSON.stringify(old), testClasses, saveGear)
    expect(parsed).toEqual({ ok: true, save: { ...old, experienceCurveVersion: 2, character: { ...character, exp: converted } } })
    if (!parsed.ok) throw new Error('舊存檔應該能讀回')
    const loaded = createGame({ world: singleMapWorld(parseMap([row], { x: 0, y: 0 })), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })
    expect(parseSave(loaded.save(savedAt), testClasses, saveGear)).toEqual(parsed)
  })

  it('依曲線版本檢查級內經驗，拒絕未知版本', () => {
    const save = validSave()
    const parse = (experienceCurveVersion: unknown, exp: number) => parseSave({ ...save, experienceCurveVersion, character: { ...save.character, level: 50, highestLevel: 50, exp } }, testClasses, saveGear)
    expect(parse(undefined, 14_705_329)).toMatchObject({ ok: false, detail: 'character.exp' })
    expect(parse(2, 58_821_315).ok).toBe(true)
    expect(parse(2, 58_821_316)).toMatchObject({ ok: false, detail: 'character.exp' })
    expect(parse(3, 0)).toMatchObject({ ok: false, detail: 'experienceCurveVersion' })
  })
})

describe('存出再讀入', () => {
  it('讀入後角色與位置的可觀察狀態和存出時相同；怪物依地圖重新生成', () => {
    const game = fightGame(toLevel2 + 5)
    killFirst(game)
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(2000)
    const before = game.snapshot()
    expect(before.monsters).toHaveLength(1)

    const parsed = parseSaveText(serializeSave(game.save(savedAt) as SaveData), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    const map = parseMap([row, row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 5, y: 1 } }])
    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: { dummy: monsterKind() }, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(loaded.snapshot().character).toEqual(before.character)
    expect(loaded.snapshot().character).toMatchObject({ level: 2, exp: 5, unspentPoints: 0, hp: 120 })
    expect(loaded.snapshot().player).toEqual({ x: 4, y: 0, destination: null, target: null, pickupTarget: null, interactTarget: null })
    expect(loaded.snapshot().monsters.map(({ x, y, hp }) => ({ x, y, hp }))).toEqual([{ x: 1, y: 0, hp: 40 }, { x: 5, y: 1, hp: 40 }])
    expect(loaded.save(savedAt)).toEqual(game.save(savedAt))
  })

  it('讀入的遊戲已有角色：不能再建角，可以繼續移動與分配屬性點', () => {
    const save = { ...validSave(), character: { ...validSave().character, level: 2, highestLevel: 2, unspentPoints: 1 } }
    const loaded = createGame({ world: singleMapWorld(parseMap([row], { x: 0, y: 0 })), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })

    expect(loaded.dispatch({ type: 'create-character', classId: 'warden', name: '別人', points: save.character.attributes })).toEqual({ ok: false, reason: 'character-exists' })
    expect(loaded.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: true })
    expect(loaded.snapshot().character).toMatchObject({ unspentPoints: 0, attributes: { str: 15 } })
  })

  it('存檔裡的位置在這張地圖上走不到時，回到出生點', () => {
    const save = { ...validSave(), player: { mapId: 'main', x: 3, y: 0 } }
    const map = parseMap(['...#......'], { x: 0, y: 0 })
    const blocked = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })
    const outside = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: { ...save, player: { mapId: 'main', x: 30, y: 4 } } })

    expect(blocked.snapshot().player).toMatchObject({ x: 0, y: 0 })
    expect(outside.snapshot().player).toMatchObject({ x: 0, y: 0 })
  })

  it('讀入後改動原存檔物件，不影響遊戲', () => {
    const save = validSave()
    const loaded = createGame({ world: singleMapWorld(parseMap([row], { x: 0, y: 0 })), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })

    ;(save.character as { level: number }).level = 9
    ;(save.character.attributes as { str: number }).str = 99

    expect(loaded.snapshot().character).toMatchObject({ level: 1, attributes: { str: 14 } })
  })
})

describe('背包、裝備與金幣的存檔', () => {
  const bareMap = parseMap([row], { x: 0, y: 0 })
  const inventory = {
    gold: 37,
    pack: [{ itemId: 'potion', enhancement: 0, quantity: 3 }, { itemId: 'sword', enhancement: 0, quantity: 1 }, { itemId: 'sword', enhancement: 0, quantity: 1 }],
    ...wearing({ weapon: 'blade', body: 'crown', ring: ['ringA', 'ringB'] }, { itemId: 'arrow', quantity: 40 }),
  }
  const load = (save: SaveData) => createGame({ world: singleMapWorld(bareMap), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })

  it('存出再讀入：金幣、背包、各欄位的裝備（戒指兩格）、彈藥欄的箭種與數量，與裝備帶來的數值都和存出時相同', () => {
    const game = createGameWithInventory(bareMap, inventory)
    const text = serializeSave(game.save(savedAt) as SaveData)
    const parsed = parseSaveText(text, testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')

    const loaded = load(parsed.save)

    expect(parsed.save.inventory).toEqual(inventory)
    expect(loaded.snapshot().inventory).toEqual(game.snapshot().inventory)
    expect(loaded.snapshot().inventory.gold).toBe(37)
    expect(loaded.snapshot().inventory).toMatchObject({ equipment: { ring: [{ id: 'ringA' }, { id: 'ringB' }] }, ammo: { item: { id: 'arrow' }, quantity: 40 }, weaponType: 'one-handed-blade' })
    expect(loaded.snapshot().character?.derived).toMatchObject({ meleeDamage: 24, defense: 17, meleeHit: 23, dodge: 16 })
    expect(loaded.save(savedAt)).toEqual(game.save(savedAt))
  })

  it('撿到的金幣與道具進存檔；地上的掉落物另存在 groundItems', () => {
    const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    const table = { entries: [{ itemId: 'sword', ratio: 4 }, { itemId: 'blade', ratio: 100 }], gold: { min: 6, max: 6, chance: 1 } }
    const game = createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind({ maxHp: 1, loot: table }) }, random: scriptedRandom(0.5, 0.5, 0, 0, 0, 0) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, killed)
    for (const groundItemId of [1, 2, 3]) {
      game.dispatch({ type: 'pick-up', groundItemId })
      collectUntil(game, events => events.some(event => event.type === 'picked-up'))
    }
    game.dispatch({ type: 'equip', itemId: 'blade', slot: 'weapon' })
    game.dispatch({ type: 'drop', itemId: 'sword' })
    expect(game.snapshot().groundItems).toHaveLength(1)

    expect(game.save(savedAt)?.inventory).toEqual({ gold: 6, pack: [], ...wearing({ weapon: 'blade' }) })
    expect(game.save(savedAt)?.groundItems).toEqual([{ mapId: 'main', x: 0, y: 0, remainingMs: 60_000, loot: { kind: 'item', itemId: 'sword', enhancement: 0, quantity: 1 } }])
  })

  it('地上的道具存出再讀入：各自剩下的時間接在新遊戲的時鐘上，名稱與稀有度依資料表重建；已消失的不存', () => {
    const map = parseMap([row], { x: 0, y: 0 })
    const game = createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'blade', quantity: 1 }, { itemId: 'potion', quantity: 2 }], ...noGear })
    game.dispatch({ type: 'drop', itemId: 'blade' })
    game.advance(20_000)
    game.dispatch({ type: 'drop', itemId: 'potion', quantity: 2 })
    game.advance(45_000)

    const saved = game.save(savedAt)
    expect(saved?.groundItems).toEqual([{ mapId: 'main', x: 0, y: 0, remainingMs: 15_000, loot: { kind: 'item', itemId: 'potion', enhancement: 0, quantity: 2 } }])
    const parsed = parseSaveText(serializeSave(saved as SaveData), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    const loaded = load(parsed.save)

    expect(loaded.snapshot().groundItems).toEqual([{ id: 1, x: 0, y: 0, expiresAt: 15_000, loot: { kind: 'item', itemId: 'potion', name: '藥水', rarity: 'common', enhancement: 0, quantity: 2 } }])
    loaded.advance(14_990)
    expect(loaded.snapshot().groundItems).toHaveLength(1)
    loaded.advance(10)
    expect(loaded.snapshot().groundItems).toEqual([])
  })

  it('讀入時資料表沒有的道具、不存在的地圖、走不到的格子上的地上道具丟掉', () => {
    const base = validSave()
    const ground = (overrides: object) => ({ mapId: 'main', x: 1, y: 0, remainingMs: 5000, loot: { kind: 'gold' as const, amount: 7 }, ...overrides })
    const save = {
      ...base,
      groundItems: [
        ground({ loot: { kind: 'item', itemId: 'nonexistent', quantity: 1 } }),
        ground({ mapId: 'elsewhere' }),
        ground({ x: 30 }),
        ground({}),
      ],
    }

    expect(load(save).snapshot().groundItems).toEqual([{ id: 1, x: 1, y: 0, expiresAt: 5000, loot: { kind: 'gold', amount: 7 } }])
  })

  it('倉庫內容進存檔：存出再讀入相同，且不計入負重；資料表沒有的道具丟掉、同種疊在一起', () => {
    const storage = [{ itemId: 'potion', enhancement: 0, quantity: 3 }, { itemId: 'sword', enhancement: 0, quantity: 1 }]
    const game = createGameWithInventory(bareMap, inventory, { storage })
    const parsed = parseSaveText(serializeSave(game.save(savedAt) as SaveData), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')

    const loaded = load(parsed.save)

    expect(parsed.save.storage).toEqual(storage)
    expect(loaded.snapshot().storage).toEqual(game.snapshot().storage)
    expect(loaded.snapshot().storage).toMatchObject([{ item: { id: 'potion' }, quantity: 3 }, { item: { id: 'sword' }, quantity: 1 }])
    expect(loaded.snapshot().inventory.weight).toBe(game.snapshot().inventory.weight)
    expect(loaded.save(savedAt)).toEqual(game.save(savedAt))

    const messy = { ...validSave(), storage: [{ itemId: 'gone', enhancement: 0, quantity: 2 }, { itemId: 'potion', enhancement: 0, quantity: 1 }, { itemId: 'potion', enhancement: 0, quantity: 2 }] }
    expect(load(messy).snapshot().storage).toMatchObject([{ item: { id: 'potion' }, quantity: 3 }])
  })

  it('倉庫欄位不合格的存檔被拒，並指出欄位', () => {
    const save = validSave()
    const { storage: _, ...withoutStorage } = save

    expect(parseSave(withoutStorage, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'storage' })
    expect(parseSave({ ...save, storage: [{ itemId: 'potion', quantity: 0 }] }, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'storage.0.quantity' })
    expect(parseSave({ ...save, storage: [{ quantity: 1 }] }, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'storage.0.itemId' })
  })

  it('存檔裡資料表沒有的道具直接丟掉，其餘照常載入', () => {
    const save = { ...validSave(), inventory: { gold: 5, pack: [{ itemId: 'gone', enhancement: 0, quantity: 2 }, { itemId: 'shell', enhancement: 0, quantity: 1 }], ...wearing({ weapon: 'gone', body: 'vest' }, { itemId: 'lost-arrow', quantity: 9 }) } }

    const loaded = load(save)

    expect(loaded.snapshot().inventory).toMatchObject({ gold: 5, pack: [{ item: { id: 'shell' }, quantity: 1 }], equipment: { weapon: [null], body: [{ id: 'vest' }] }, ammo: null })
  })

  it('欄位不符的裝備（背心放武器欄、短劍放身體欄、戒指放項鍊欄、箭放戒指欄、未知欄位）載入時丟掉，不給加成、也不退回背包', () => {
    const save = { ...validSave(), inventory: { gold: 0, pack: [], ...wearing({ weapon: 'vest', body: 'sword', necklace: 'ringA', ring: ['arrow', 'ringA'], nowhere: 'blade' }, { itemId: 'sword', quantity: 3 }) } }

    const loaded = load(save)

    expect(loaded.snapshot().inventory).toMatchObject({ equipment: { weapon: [null], body: [null], necklace: [null], ring: [null, { id: 'ringA' }] }, pack: [], ammo: null })
    expect(Object.keys(loaded.snapshot().inventory.equipment)).not.toContain('nowhere')
    expect(loaded.snapshot().character?.derived).toMatchObject({ meleeDamage: 15, defense: 6, dodge: 11 })
  })

  it('讀入後改動原存檔物件，不影響背包', () => {
    const save = { ...validSave(), inventory: { gold: 5, pack: [{ itemId: 'potion', enhancement: 0, quantity: 2 }], ...noGear } }
    const loaded = load(save)

    ;(save.inventory.pack[0] as { quantity: number }).quantity = 99
    save.inventory.gold = 99

    expect(loaded.snapshot().inventory).toMatchObject({ gold: 5, pack: [{ quantity: 2 }] })
  })

  it('背包欄位不合格的存檔被拒，並指出欄位', () => {
    const save = validSave()
    const reject = (changed: unknown) => parseSave({ ...save, inventory: changed }, testClasses, saveGear)
    const good = { gold: 0, pack: [], ...noGear }

    const { inventory: _, ...withoutInventory } = save
    expect(parseSave(withoutInventory, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory' })
    expect(reject({ ...good, gold: -1 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.gold' })
    expect(reject({ ...good, gold: 1.5 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.gold' })
    expect(reject({ ...good, pack: [{ itemId: 'sword', quantity: 0 }] })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.pack.0.quantity' })
    expect(reject({ ...good, pack: [{ quantity: 1 }] })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.pack.0.itemId' })
    expect(reject({ ...good, equipment: { weapon: [{ itemId: 'a', enhancement: 0 }, 'blade'] } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.equipment.weapon.1' })
    expect(reject({ ...good, equipment: { weapon: 'blade' } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.equipment.weapon' })
    expect(reject({ ...good, ammo: { itemId: 'arrow', quantity: 0 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.ammo.quantity' })
    expect(reject({ gold: 0, pack: [], equipment: good.equipment })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.ammo' })
  })
})

describe('讀入驗證', () => {
  const rejects = (raw: unknown) => parseSave(raw, testClasses, saveGear)

  it('完整的存檔通過', () => {
    expect(rejects(validSave())).toEqual({ ok: true, save: validSave() })
  })

  it('不是 JSON：原因為 not-json', () => {
    expect(parseSaveText('{"version": 1,', testClasses, saveGear)).toEqual({ ok: false, reason: 'not-json' })
    expect(parseSaveText('', testClasses, saveGear)).toEqual({ ok: false, reason: 'not-json' })
  })

  it('版本不符：原因為 unsupported-version', () => {
    expect(rejects({ ...validSave(), version: 1 })).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(rejects({ ...validSave(), version: 0 })).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(rejects({ ...validSave(), version: saveVersion + 1 })).toEqual({ ok: false, reason: 'unsupported-version' })
  })

  it('版本 2 的字面樣本（裝備只有武器與防具兩欄）被拒為 unsupported-version，不遷移', () => {
    const version2 = '{"version": 2, "inventory": {"gold": 0, "pack": [], "equipment": {"weapon": null, "armor": null}}}'

    expect(parseSaveText(version2, testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
  })

  it('結構不符：原因為 invalid-structure，並指出第一個出問題的欄位', () => {
    const save = validSave()
    const { character: _, ...withoutCharacter } = save
    expect(rejects(withoutCharacter)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character' })
    expect(rejects(null)).toMatchObject({ ok: false, reason: 'invalid-structure' })
    expect(rejects([])).toMatchObject({ ok: false, reason: 'invalid-structure' })
    expect(rejects({ ...save, version: undefined })).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'version' })
    expect(rejects({ ...save, savedAt: '昨天' })).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'savedAt' })
    expect(rejects({ ...save, player: { mapId: 'main', x: 1.5, y: 0 } })).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'player.x' })
    expect(rejects({ ...save, character: { ...save.character, level: 100 } })).toMatchObject({ ok: false, detail: 'character.level' })
    expect(rejects({ ...save, character: { ...save.character, name: '' } })).toMatchObject({ ok: false, detail: 'character.name' })
    expect(rejects({ ...save, character: { ...save.character, attributes: { ...save.character.attributes, str: 'x' } } })).toMatchObject({
      ok: false,
      detail: 'character.attributes.str',
    })
  })

  it('數值彼此矛盾的存檔被拒：HP/MP 超過上限、經驗超過升級所需、已在上限卻有經驗', () => {
    const { character } = validSave()
    expect(rejects({ ...validSave(), character: { ...character, hp: 111 } })).toMatchObject({ ok: false, detail: 'character.hp' })
    expect(rejects({ ...validSave(), character: { ...character, mp: 35 } })).toMatchObject({ ok: false, detail: 'character.mp' })
    expect(rejects({ ...validSave(), character: { ...character, exp: toLevel2 } })).toMatchObject({ ok: false, detail: 'character.exp' })
    expect(rejects({ ...validSave(), character: { ...character, level: 99, highestLevel: 99, hp: 1, exp: 1 } })).toMatchObject({ ok: false, detail: 'character.exp' })
    expect(rejects({ ...validSave(), character: { ...character, level: 2, highestLevel: 1 } })).toMatchObject({ ok: false, detail: 'character.highestLevel' })
  })

})

describe('快捷欄存檔', () => {
  const bareMap = parseMap([row], { x: 0, y: 0 })
  const reload = (save: SaveData) => createGame({ world: singleMapWorld(bareMap), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })
  const layout = [
    { kind: 'skill', skillId: 'smash' },
    { kind: 'item', itemId: 'tonic' },
    null,
    { kind: 'skill', skillId: 'guard' },
    null,
    null,
    null,
    { kind: 'item', itemId: 'scroll' },
    ...Array.from({ length: 8 }, () => null),
  ] as const

  function saved(game: Game): SaveData {
    const save = game.save(savedAt)
    if (!save) throw new Error('已建角的遊戲應該能存檔')
    return save
  }

  function configured() {
    const game = createGameWithInventory(bareMap, { gold: 0, pack: [{ itemId: 'tonic', quantity: 2 }], ...noGear }, { learned: ['guard'] })
    layout.forEach((entry, slot) => game.dispatch({ type: 'set-hotbar', slot, entry }))
    return game
  }

  it('存出再讀入：快捷欄配置相同', () => {
    const save = saved(configured())
    expect(save.hotbar).toEqual(layout)

    const parsed = parseSaveText(serializeSave(save), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存出的存檔應該通過驗證')
    const loaded = reload(parsed.save)
    expect(loaded.snapshot().hotbar.map(slot => (slot?.kind === 'skill' ? slot.skill.id : slot?.kind === 'item' ? slot.item.id : null))).toEqual(['smash', 'tonic', null, 'guard', null, null, null, 'scroll', ...Array.from({ length: 8 }, () => null)])
    expect(loaded.snapshot().hotbar[1]).toMatchObject({ kind: 'item', quantity: 2 })
  })

  it('重新載入保留技能冷卻與增益，舊 v8 缺少續玩欄位仍可讀取', () => {
    const game = configured()
    game.dispatch({ type: 'use-hotbar', slot: 3 })
    expect(game.snapshot().buffs).toHaveLength(1)

    game.advance(100)
    const parsed = parseSaveText(serializeSave(saved(game)), testClasses, saveGear)
    if (!parsed.ok) throw new Error(parsed.detail)
    const resumed = reload(parsed.save)
    expect(resumed.snapshot().buffs).toEqual(game.snapshot().buffs)
    expect(resumed.snapshot().skills).toEqual(game.snapshot().skills)
    expect(resumed.snapshot().character).toEqual(game.snapshot().character)

    delete parsed.save.resumeEffects
    delete parsed.save.character.gender
    const legacy = parseSaveText(serializeSave(parsed.save), testClasses, saveGear)
    if (!legacy.ok) throw new Error(legacy.detail)
    const loaded = reload(legacy.save)
    expect(loaded.snapshot().buffs).toEqual([])
    expect(loaded.snapshot().skills.map(skill => skill.cooldownRemainingMs)).toEqual([0, 0, 0])
    expect(loaded.snapshot().character?.derived.defense).toBe(6)
  })

  it('資料表裡沒有的技能或道具（存檔來自別的版本）讀入時清成空格', () => {
    const save = { ...validSave(), hotbar: [{ kind: 'skill', skillId: 'gone' }, { kind: 'item', itemId: 'gone' }, { kind: 'item', itemId: 'sword' }, { kind: 'skill', skillId: 'smash' }, ...Array.from({ length: 12 }, () => null)] } satisfies SaveData

    const loaded = reload(save)

    expect(loaded.snapshot().hotbar.map(slot => slot?.kind ?? null)).toEqual([null, null, null, 'skill', ...Array.from({ length: 12 }, () => null)])
  })

  it('快捷欄欄位不合格的存檔被拒，並指出欄位', () => {
    const save = validSave()
    const { hotbar } = save
    const reject = (changed: unknown) => parseSave({ ...save, hotbar: changed }, testClasses, saveGear)

    const { hotbar: _, ...withoutHotbar } = save
    expect(parseSave(withoutHotbar, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar' })
    expect(reject(hotbar.slice(1))).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar' })
    expect(reject([...hotbar, null])).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar' })
    expect(reject([{ kind: 'spell', skillId: 'smash' }, ...hotbar.slice(1)])).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar.0.kind' })
    expect(reject([{ kind: 'skill' }, ...hotbar.slice(1)])).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar.0.skillId' })
    expect(reject([...hotbar.slice(1), { kind: 'item', itemId: 5 }])).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar.15.itemId' })
  })
})

describe('金幣上限與倉庫格數的存檔驗證', () => {
  const gameOptionsFor = () => ({ world: singleMapWorld(parseMap([row], { x: 0, y: 0 })), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData })
  const reject = (save: unknown) => parseSave(save, testClasses, saveGear)

  it('金幣剛好 20 億往返不變；超過上限整筆拒絕', () => {
    const game = createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold: 2_000_000_000, pack: [], ...noGear })
    const save = game.save(savedAt)
    expect(save && reject(save).ok).toBe(true)
    expect(createGame({ ...gameOptionsFor(), save: save as SaveData }).snapshot().inventory.gold).toBe(2_000_000_000)

    const over = validSave()
    expect(reject({ ...over, inventory: { ...over.inventory, gold: 2_000_000_001 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.gold' })
  })

  it('倉庫剛好 80 格往返不變、81 格整筆拒絕（先算格再丟資料表沒有的道具）', () => {
    const full = { ...validSave(), storage: [{ itemId: 'sword', enhancement: 0, quantity: 80 }] }
    expect(reject(full).ok).toBe(true)
    const game = createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold: 0, pack: [], ...noGear }, { storage: [{ itemId: 'sword', quantity: 80 }] })
    expect(game.snapshot().storageInfo.used).toBe(80)
    expect(createGame({ ...gameOptionsFor(), save: game.save(savedAt) as SaveData }).snapshot().storageInfo.used).toBe(80)

    const over = { ...validSave(), storage: [{ itemId: 'sword', enhancement: 0, quantity: 80 }, { itemId: 'gone', enhancement: 0, quantity: 1 }] }
    expect(reject(over)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'storage' })
  })
})

describe('飽食度與版本 6 的存檔', () => {
  const reject = (save: unknown) => parseSave(save, testClasses, saveGear)

  it.each([0, 149, 150, 1000])('飽食度 %i 存出再讀入不變', satiety => {
    const game = createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold: 0, pack: [], ...noGear }, { character: { satiety } })
    const save = game.save(savedAt)
    const parsed = reject(JSON.parse(serializeSave(save as SaveData)))
    if (!parsed.ok) throw new Error('應該讀得回來')
    const loaded = createGame({ world: singleMapWorld(parseMap([row], { x: 0, y: 0 })), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(loaded.snapshot().character?.satiety).toBe(satiety)
  })

  it('飽食度超出 0 到 1000 或不是整數整筆拒絕；缺欄位也拒絕', () => {
    const base = validSave()
    expect(reject({ ...base, character: { ...base.character, satiety: 1001 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.satiety' })
    expect(reject({ ...base, character: { ...base.character, satiety: -1 } }).ok).toBe(false)
    expect(reject({ ...base, character: { ...base.character, satiety: 5.5 } }).ok).toBe(false)
    const { satiety: _, ...without } = base.character
    expect(reject({ ...base, character: without }).ok).toBe(false)
  })

  it('版本 5 的存檔以 unsupported-version 拒絕', () => {
    expect(reject({ ...validSave(), version: 5 })).toEqual({ ok: false, reason: 'unsupported-version' })
  })
})
