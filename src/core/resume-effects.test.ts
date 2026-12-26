import { withOverland } from './overland'
import { parseMap } from './map'
import { monsterKind, singleMapWorld } from './test-support'
import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { adventureClasses, withExpeditionGear } from '../adventure'
import { createGame, type Game } from './game'
import { mulberry32 } from './random'
import { parseSaveText, serializeSave, type SaveData } from './save'
import { cast } from './test-companions'

const options = { world, random: mulberry32(1), monsterKinds, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots, enhancement: enhancementData }
const savedAt = new Date('2026-12-14T00:00:00Z')

function start(classId = 'warden') {
  const game = createGame(options)
  const points = classId === 'warden' ? { str: 6, dex: 0, con: 6, int: 0, spi: 0 } : { str: 0, dex: 0, con: 0, int: 8, spi: 8 }
  expect(game.dispatch({ type: 'create-character', name: '艾倫', classId, points }).ok).toBe(true)
  return game
}

function saved(game: Game) {
  const save = game.save(savedAt)
  if (!save) throw new Error('建角後應可存檔')
  return save
}

const gear = { items, weaponTypes, slots: equipmentSlots, enhancement: enhancementData, world }
const parse = (raw: unknown) => parseSaveText(JSON.stringify(raw), options.classes, gear)
function roundTrip(save: SaveData) {
  const result = parseSaveText(serializeSave(save), options.classes, gear)
  if (!result.ok) throw new Error(result.detail ?? result.reason)
  return result.save
}

function resume(game: Game) {
  const save = roundTrip(saved(game))
  const loaded = createGame({ ...options, save })
  expect(saved(loaded).resumeEffects).toEqual(save.resumeEffects)
  return loaded
}

it('重讀兩次，藥水、職業增益和冷卻只走遊戲時間，不重播指令', () => {
  const game = start()
  for (const itemId of ['green-potion', 'courage-potion']) expect(game.dispatch({ type: 'use-item', itemId }).ok).toBe(true)
  expect(cast(game, 'ash-ward').ok).toBe(true)
  game.advance(1000)
  const loaded = resume(resume(game))
  expect(loaded.snapshot().buffs).toEqual(game.snapshot().buffs)
  expect(loaded.snapshot().skills).toEqual(game.snapshot().skills)
  expect(loaded.drainEvents()).toEqual([])
  expect(saved(loaded)).toEqual(saved(game))
})

it('焰語者的星露蜜與癒光保留計時，冷卻結束後才可再施法', () => {
  const game = start('flamespeaker')
  expect(game.snapshot().inventory).toMatchObject({ load: 'normal' })
  expect(game.dispatch({ type: 'use-item', itemId: 'star-nectar' }).ok).toBe(true)
  expect(cast(game, 'mend')).toEqual({ ok: true })
  game.advance(1100)
  const loaded = resume(game)
  expect(loaded.snapshot().character).toEqual(game.snapshot().character)
  expect(saved(loaded).resumeEffects!).toEqual({
    buffs: [{ skillId: 'item:star-nectar', remainingMs: 298900 }],
    cooldowns: [{ skillId: 'mend', remainingMs: 900 }],
  })
  expect(cast(loaded, 'mend')).toEqual({ ok: false, reason: 'on-cooldown' })
  loaded.advance(900)
  expect(cast(loaded, 'mend').ok).toBe(true)
})

it('變身沿用 v8，不重用卷軸；舊檔缺少續玩欄位時仍清除增益與冷卻', () => {
  const save = saved(start())
  save.inventory.pack.push({ itemId: 'transform-scroll-1', quantity: 1, enhancement: 0 })
  const game = createGame({ ...options, save })
  expect(cast(game, 'ash-ward').ok).toBe(true)
  expect(game.dispatch({ type: 'use-item', itemId: 'transform-scroll-1', formId: 'ash-moth' }).ok).toBe(true)
  game.advance(1000)
  const loaded = resume(game)
  expect(saved(loaded).form).toEqual({ formId: 'ash-moth', remainingMs: 599000 })
  expect(saved(loaded).inventory).toEqual(saved(game).inventory)
  expect(loaded.snapshot().buffs).toEqual(game.snapshot().buffs)
  const original = saved(game)
  expect(original.version).toBe(8)
  delete original.resumeEffects
  delete original.character.gender
  const plain = createGame({ ...options, save: roundTrip(original) })
  expect(plain.snapshot().form).toEqual(game.snapshot().form)
  expect(saved(plain).resumeEffects!).toEqual({ buffs: [], cooldowns: [] })
})

it('匯入拒絕損壞的性別、增益、冷卻、護盾、契約、配方與記點', () => {
  const save = saved(start())
  const timer = { skillId: 'ash-ward', remainingMs: 100 }
  expect(parse({ ...save, character: { ...save.character, gender: 'unknown' } })).toMatchObject({ ok: false, detail: 'character.gender' })
  const invalid = [
    { buffs: [null] }, { buffs: [{ ...timer, name: '假藥', effect: { bonuses: { defense: 10000 } } }] },
    { cooldowns: [{ ...timer, remainingMs: 0.5 }] }, { combo: { stacks: 0, remainingMs: 100 } },
    { stealth: { ...timer, remainingMs: -1 } }, { shield: { ...timer, strength: 0 } }, { castRemainingMs: 0 },
    { hires: [null] }, { trackedRecipeId: ['veil-fang'] }, { hearthMark: { mapId: 'field', x: 11, y: 6, target: 'town' } },
  ]
  for (const resumeEffects of [null, [], {}, ...invalid.map(bad => ({ ...save.resumeEffects, ...bad }))]) {
    expect(parse({ ...save, resumeEffects })).toMatchObject({ ok: false, reason: 'invalid-structure' })
  }
})

it('不採信錯誤職業、未學技能、超時與重複群組', () => {
  const timer = (skillId: string, remainingMs = 100) => ({ skillId, remainingMs })
  const resumeEffects = {
    buffs: [
      timer('item:wind-wafer'), timer('item:hp-potion'), timer('item:__proto__'), timer('item:blue-potion', 300001),
      timer('constructor'), timer('flame-strike'), timer('smoke-veil'), timer('battle-fervor'),
      timer('item:green-potion'), timer('item:green-potion', 200), timer('item:greater-green-potion', 300),
    ],
    cooldowns: [timer('ash-ward', 999999), timer('mend')],
  }
  const save = roundTrip({ ...saved(start()), resumeEffects })
  const loaded = createGame({ ...options, save })
  expect(loaded.snapshot().buffs).toEqual([{ ...timer('item:green-potion'), name: '綠色藥水' }])
  expect(loaded.snapshot().character?.derived.defense).toBe(start().snapshot().character?.derived.defense)
  expect(saved(loaded).resumeEffects?.cooldowns).toEqual([timer('ash-ward', 30000)])
})

it('爐壁保留已損耗的護盾值、來源與剩餘時間，不接受超額護盾或錯誤來源', () => {
  const save = saved(start())
  save.learnedSkills.push('hearth-wall')
  const game = createGame({ ...options, save })
  expect(cast(game, 'hearth-wall').ok).toBe(true)
  game.advance(500)
  const effects = saved(game).resumeEffects!
  expect(effects.shield).toEqual({ skillId: 'hearth-wall', remainingMs: 14500, strength: game.snapshot().shield })
  const shield = { skillId: 'hearth-wall', remainingMs: 14500, strength: 7 }
  const load = (entry: typeof shield) => createGame({ ...options, save: roundTrip({ ...saved(game), resumeEffects: { ...effects, shield: entry } }) })
  const loaded = resume(load(shield))
  expect(loaded.snapshot().shield).toBe(7)
  expect(loaded.drainEvents()).toEqual([])
  loaded.advance(14500)
  expect(loaded.snapshot().shield).toBe(0)
  for (const invalid of [{ ...shield, skillId: 'ember-aegis' }, { ...shield, strength: 9999 }, { ...shield, remainingMs: 15000 }]) {
    expect(load(invalid).snapshot().shield).toBe(0)
  }
})

it('施法鎖跨重開，結束前不能施放其他技能，缺少施法鎖時從冷卻推回', () => {
  const game = start('flamespeaker')
  expect(cast(game, 'mend')).toEqual({ ok: true })
  game.advance(250)
  const loaded = resume(resume(game))
  expect(cast(loaded, 'firebolt')).toEqual({ ok: false, reason: 'casting' })
  loaded.advance(750)
  expect(cast(loaded, 'mend')).toEqual({ ok: false, reason: 'on-cooldown' })
  const oldEffects = { buffs: [], cooldowns: [{ skillId: 'mend', remainingMs: 1750 }] }
  const old = createGame({ ...options, save: roundTrip({ ...saved(game), resumeEffects: oldEffects }) })
  expect(old.snapshot().castRemainingMs).toBe(750)
  const shortLock = { ...oldEffects, castRemainingMs: 10 }
  const tampered = createGame({ ...options, save: roundTrip({ ...saved(game), resumeEffects: shortLock }) })
  expect(cast(tampered, 'firebolt')).toEqual({ ok: false, reason: 'casting' })
})

function arena(classId: string) {
  const map = parseMap(['.....'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
  const setup = { ...options, world: singleMapWorld(map), monsterKinds: { dummy: monsterKind({ maxHp: 9000, attackIntervalMs: 600000 }) } }
  const game = createGame(setup)
  const points = classId === 'flamespeaker' ? { str: 0, dex: 0, con: 0, int: 8, spi: 8 } : { str: 7, dex: 7, con: 0, int: 0, spi: 0 }
  expect(game.dispatch({ type: 'create-character', classId, points, name: '艾倫' }).ok).toBe(true)
  const reload = (source: Game, resumeEffects = saved(source).resumeEffects) => createGame({ ...setup, save: roundTrip({ ...saved(source), resumeEffects }) })
  return { game, reload }
}

it('煙遁重讀保留來源與剩餘時間，出手解除只加速一次，逾時不加速', () => {
  const { game, reload } = arena('smokewalker')
  expect(cast(game, 'smoke-veil').ok).toBe(true)
  game.advance(500)
  const loaded = reload(reload(game))
  expect(loaded.snapshot().statuses).toEqual(game.snapshot().statuses)
  expect(loaded.drainEvents()).toEqual([])
  loaded.dispatch({ type: 'attack', monsterId: 1 })
  loaded.advance(100)
  expect(loaded.drainEvents().filter(event => event.type === 'buff-started')).toHaveLength(1)
  const broken = reload(loaded)
  expect(broken.snapshot().statuses).toEqual([])
  expect(broken.snapshot().buffs).toEqual(loaded.snapshot().buffs)
  expect(broken.drainEvents()).toEqual([])
  const expired = reload(game)
  expired.advance(19500)
  expect(expired.snapshot().statuses).toEqual([])
  expect(expired.snapshot().buffs).toEqual([])
  const effects = saved(game).resumeEffects!
  const fake = { ...effects, buffs: [{ skillId: 'smoke-veil', remainingMs: 5000 }] }
  expect(reload(game, fake).snapshot().buffs).toEqual([])
})

it('零冷卻火矢仍保留施法鎖，不重打目標', () => {
  const { game, reload } = arena('flamespeaker')
  game.dispatch({ type: 'attack', monsterId: 1 })
  expect(cast(game, 'firebolt')).toEqual({ ok: true })
  game.advance(100)
  const loaded = reload(game)
  expect(cast(loaded, 'mend')).toEqual({ ok: false, reason: 'casting' })
  loaded.advance(500)
  expect(loaded.drainEvents()).toEqual([])
  expect(cast(loaded, 'mend').ok).toBe(true)
})

it('連擊層數與剩餘時間延續，超出可用層數不生效', () => {
  const { game, reload } = arena('bladedancer')
  game.dispatch({ type: 'attack', monsterId: 1 })
  expect(game.dispatch({ type: 'use-hotbar', slot: 0 }).ok).toBe(true)
  game.advance(200)
  const loaded = reload(game)
  expect(loaded.snapshot().statuses).toMatchObject([{ kind: 'combo', remainingMs: 3800, stacks: 1 }])
  loaded.advance(3800)
  expect(loaded.snapshot().statuses).toEqual([])
  const fake = { ...saved(game).resumeEffects!, combo: { remainingMs: 3800, stacks: 6 } }
  expect(reload(game, fake).snapshot().statuses).toEqual([])
})

function hiredParty() {
  const hero = createGame(options)
  expect(hero.dispatch({ type: 'create-character', classId: 'lampbearer', name: '艾倫', points: { str: 0, dex: 0, con: 0, int: 7, spi: 8 } }).ok).toBe(true)
  const save = saved(hero)
  save.character.level = save.character.highestLevel = 24
  save.learnedSkills.push('ember-aegis', 'lamp-wisp')
  save.companions.push({ kind: 'merc-hearth-blade', power: 1, hp: 85, remainingMs: 60000 })
  return createGame({ ...options, save })
}

it('護燼與燈火庇護在傭兵建立後還原，重讀不增加強度、時間、契約或施法次數', () => {
  const game = hiredParty()
  expect(cast(game, 'ember-aegis').ok).toBe(true)
  expect(cast(game, 'lamp-ward').ok).toBe(true)
  game.advance(500)
  expect(game.snapshot().companions[0]).toMatchObject({ hp: 85, maxHp: 195, shield: 49, buffs: [{ skillId: 'lamp-ward', remainingMs: 29500 }] })
  const loaded = resume(resume(game))
  expect(loaded.snapshot().companions).toEqual(game.snapshot().companions)
  expect(saved(loaded)).toEqual(saved(game))
  expect(loaded.drainEvents()).toEqual([])
  loaded.advance(19500)
  expect(loaded.snapshot().companions[0]).toMatchObject({ shield: 0, buffs: [{ remainingMs: 10000 }] })
  expect(resume(loaded).snapshot().companions).toEqual(loaded.snapshot().companions)
  const plain = createGame({ ...options, save: { ...saved(game), resumeEffects: undefined } })
  expect(plain.snapshot().companions[0]).toMatchObject({ shield: 0, buffs: [] })
})

it('指定傭兵的護盾與增益不轉給玩家，拒絕錯誤契約、重複紀錄、非法來源與超額', () => {
  const game = hiredParty()
  for (const skillId of ['ember-aegis', 'lamp-ward']) {
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0, ally: 1 }).ok).toBe(true)
  }
  const effects = saved(game).resumeEffects!
  const hire = effects.hires?.[0]
  if (!hire?.shield) throw new Error('缺少傭兵護盾')
  const load = (hires: typeof effects.hires) => createGame({ ...options, save: { ...saved(game), resumeEffects: { ...effects, hires } } }).snapshot()
  const partial = load([{ ...hire, shield: { ...hire.shield, strength: 9 } }])
  expect(partial).toMatchObject({ shield: 0, buffs: [], companions: [{ shield: 9, buffs: [{ skillId: 'lamp-ward' }] }] })
  for (const hires of [[hire, hire], [{ ...hire, hireId: 'hearth-bow' }], [{ ...hire, remainingMs: 400 }]]) {
    expect(load(hires).companions[0]).toMatchObject({ shield: 0, buffs: [] })
  }
  for (const strength of [49, 40]) {
    const legacyEffects = { ...effects, hires: [{ ...hire, shield: { ...hire.shield, strength } }] }
    const restored = createGame({ ...options, save: roundTrip({ ...saved(game), resumeEffects: legacyEffects }) })
    expect(restored.snapshot().companions[0]).toMatchObject({
      hireId: 'hearth-blade', hp: 85, maxHp: 195, shield: strength, buffs: [{ skillId: 'lamp-ward', remainingMs: 30000 }],
    })
    expect(saved(restored).resumeEffects).toEqual(legacyEffects)
    expect(saved(resume(restored))).toEqual(saved(restored))
  }
  const invalid = [{ ...hire, shield: { ...hire.shield, strength: 50 }, buffs: [
    { skillId: 'item:green-potion', remainingMs: 500 }, { skillId: 'lamp-ward', remainingMs: 31000 },
    { skillId: 'lamp-valor', remainingMs: 30000 }, { skillId: 'lamp-mend', remainingMs: 100 },
  ] }]
  expect(load(invalid).companions[0]).toMatchObject({ shield: 0, buffs: [] })
  const duplicate = [{ ...hire, buffs: [...hire.buffs, ...hire.buffs] }]
  expect(load(duplicate).companions[0]?.buffs).toHaveLength(1)
  const { hires, ...legacy } = effects
  const old = createGame({ ...options, save: roundTrip({ ...saved(game), resumeEffects: legacy }) })
  expect(old.snapshot().companions[0]).toMatchObject({ shield: 0, buffs: [] })
})

it('同隊召喚物不寫進傭兵續玩資料', () => {
  const game = hiredParty()
  expect(cast(game, 'lamp-wisp').ok).toBe(true)
  expect(cast(game, 'lamp-ward').ok).toBe(true)
  expect(game.snapshot().companions).toHaveLength(2)
  expect(saved(game).resumeEffects!.hires).toHaveLength(1)
  expect(resume(game).snapshot().companions).toMatchObject([{ hireId: 'hearth-blade', buffs: [{ skillId: 'lamp-ward' }] }])
})

it('舊角色不補發歸途戒指，可在爐火鎮用 120 金幣購買並穿戴', () => {
  const save = saved(start())
  save.inventory.equipment.ring = [null, null]
  save.inventory.gold = 120
  save.player = { mapId: 'town', x: 9, y: 9 }
  const game = createGame({ ...options, save })
  expect(game.snapshot().inventory.equipment.ring).toEqual([null, null])
  expect(game.dispatch({ type: 'buy', itemId: 'hearth-ring' })).toEqual({ ok: true })
  expect(game.snapshot().inventory.gold).toBe(0)
  expect(game.dispatch({ type: 'equip', slot: 'ring', itemId: 'hearth-ring' })).toEqual({ ok: true })
  expect(game.snapshot().inventory.equipment.ring?.[0]).toMatchObject({ id: 'hearth-ring', weight: 0.5, bonuses: {} })
})

it('舊進度沒有記點仍能續玩，損壞、據點、牆壁或傳送門的記點不能還原', () => {
  const save = saved(start())
  const effects = { buffs: [], cooldowns: [] }
  const old = createGame({ ...options, save }).snapshot()
  expect(old.hearthMark).toBeUndefined()
  for (const hearthMark of [
    { mapId: '__proto__', x: 1, y: 1 }, { mapId: 'town', x: 11, y: 9 },
    { mapId: 'field', x: 13, y: 53 }, { mapId: 'field', x: 25, y: 1 },
  ]) {
    const resumeEffects = { ...effects, hearthMark }
    const restored = createGame({ ...options, save: roundTrip({ ...save, resumeEffects }) }).snapshot()
    expect(restored.hearthMark).toBeUndefined()
  }
})

it('各職業保留原始配備，僅在空戒指欄預裝一枚歸途戒指', () => {
  for (const [id, def] of Object.entries(classes)) {
    expect(def.starterKit.equipped ?? []).not.toContain('hearth-ring')
    const expected = [...(def.starterKit.equipped ?? []), 'hearth-ring']
    if (id === 'warden') expected.push('rusty-sword')
    expect(options.classes[id]!.starterKit.equipped).toEqual(expected)
  }
  expect(saved(start()).inventory.equipment.ring).toEqual([{ itemId: 'hearth-ring', enhancement: 0 }, null])
})

it('回城後關頁保留本地記點，卸戒再讀檔不能返獵，重戴返回後再讀檔已無記點', () => {
  const setup = { ...options, world: withOverland(world) }
  const mark = { mapId: 'field', x: 35, y: 80 }
  const save = saved(start())
  save.player = mark
  save.inventory.equipment.ring = [null, { itemId: 'hearth-ring', enhancement: 0 }]
  const game = createGame({ ...setup, save })
  const reload = (source: Game) => createGame({ ...setup, save: roundTrip(saved(source)) })
  expect(game.dispatch({ type: 'hearth-ring', action: 'home' })).toEqual({ ok: true })
  const town = reload(game)
  expect(town.snapshot()).toMatchObject({ mapId: 'town', hearthMark: mark })
  const effects = saved(town).resumeEffects!
  expect(effects.hearthMark).toEqual(mark)
  expect(town.dispatch({ type: 'unequip', slot: 'ring', index: 1 }).ok).toBe(true)
  const unarmed = reload(town)
  expect(unarmed.dispatch({ type: 'hearth-ring', action: 'return' })).toEqual({ ok: false, reason: 'ring-required' })
  expect(unarmed.snapshot().hearthMark).toEqual(mark)
  expect(unarmed.dispatch({ type: 'equip', itemId: 'hearth-ring', slot: 'ring', index: 0 }).ok).toBe(true)
  expect(unarmed.dispatch({ type: 'hearth-ring', action: 'return' })).toEqual({ ok: true })
  const field = reload(unarmed)
  expect(saved(field).player).toEqual(mark)
  expect(field.snapshot()).not.toHaveProperty('hearthMark')
  expect(saved(field).resumeEffects!).not.toHaveProperty('hearthMark')
})

it('已有兩枚戒指時保留原配備，已有歸途戒指時不重複發放', () => {
  const def = classes.warden!
  for (const equipped of [['copper-ring', 'ash-signet'], ['hearth-ring']]) {
    const equippedClasses = withExpeditionGear({ warden: { ...def, starterKit: { ...def.starterKit, equipped } } })
    expect(equippedClasses.warden!.starterKit.equipped).toEqual([...equipped, 'rusty-sword'])
  }
})

it('沒有相符冷卻的灰燼護體不能從匯入檔獲得，不會補滿 HP 或 MP', () => {
  const save = saved(start())
  save.character.hp = 7
  save.character.mp = 4
  save.resumeEffects = { buffs: [{ skillId: 'ash-ward', remainingMs: 20000 }], cooldowns: [] }
  const game = createGame({ ...options, save: roundTrip(save) })
  expect(game.snapshot().buffs).toEqual([])
  expect(resume(game).snapshot().character).toMatchObject({ hp: 7, mp: 4 })
})

// 2ca9e03 的 e2e/support.ts wardenSave，固定舊格式，避免用新版存檔器產生相容性測資。
it('正式版既有 v8 在連續戶外世界原地重讀，保留全份舊欄位，不補發物品', () => {
  const legacy = {
    version: 8,
    savedAt: '2026-12-01T08:00:00.000Z',
    character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
    player: { mapId: 'town', x: 11, y: 9 },
    inventory: {
      gold: 0, pack: [], ammo: null,
      equipment: { weapon: [null], offhand: [null], head: [null], body: [null], hands: [null], feet: [null], cloak: [null], necklace: [null], ring: [null, null] },
    },
    storage: [], learnedSkills: ['flame-strike', 'ash-ward'], hotbar: Array.from({ length: 16 }, () => null),
    companions: [], form: null, groundItems: [], visitedSettlements: ['ember-hearth'], bossRespawns: {}, quests: {},
    casualMode: false, muted: false, rates: { exp: 1, gold: 1, drop: 1 },
  }
  const parsed = parse(legacy)
  if (!parsed.ok) throw new Error(parsed.detail ?? parsed.reason)
  expect(parsed.save).toEqual({ ...legacy, experienceCurveVersion: 2, dungeonLayoutVersion: 2, continentLayoutVersion: 1, mineLayoutVersion: 1, templeLayoutVersion: 1, sluiceLayoutVersion: 1, towerLayoutVersion: 1 })
  const game = createGame({ ...options, world: withOverland(world), save: parsed.save })
  expect(game.save(new Date(legacy.savedAt))).toEqual({
    ...legacy, experienceCurveVersion: 2, dungeonLayoutVersion: 2, continentLayoutVersion: 1, mineLayoutVersion: 1, templeLayoutVersion: 1, sluiceLayoutVersion: 1, towerLayoutVersion: 1, character: { ...legacy.character, gender: 'male' }, resumeEffects: { buffs: [], cooldowns: [] },
  })
})

it('匯入限制裝備與限時道具展開總量，不把一般堆疊數量當作展開件數', () => {
  const save = saved(start())
  const ring = { itemId: 'hearth-ring', quantity: 4294967296, enhancement: 0 }
  const timed = { ...ring, itemId: 'ember-waymark', remainingMs: 100 }
  const pack = (pack: SaveData['inventory']['pack']) => ({ ...save, inventory: { ...save.inventory, pack } })
  const ground = (quantity: number) => ({ ...save.player, remainingMs: 1000, loot: { ...ring, kind: 'item', quantity } })
  for (const raw of [
    pack([ring]), pack([timed]), { ...save, storage: [timed] }, { ...save, groundItems: [ground(ring.quantity)] },
    pack([{ ...ring, quantity: 2048 }, { ...timed, quantity: 2049 }]),
    { ...save, groundItems: [ground(4097)] },
  ]) expect(parse(raw)).toMatchObject({ ok: false, reason: 'invalid-structure' })

  const stacked = { ...ring, itemId: 'green-potion' }
  const game = createGame({ ...options, save: roundTrip(pack([{ ...ring, quantity: 2 }, stacked])) })
  expect(saved(game).inventory.pack).toEqual([{ ...ring, quantity: 1 }, { ...ring, quantity: 1 }, stacked])
  expect(saved(resume(game))).toEqual(saved(game))
})

it('繼承鍵不能充當道具或技能，直接還原時清空對應欄位', () => {
  const save = saved(start())
  const entry = { itemId: '__proto__', quantity: 1, enhancement: 0 }
  save.hotbar[0] = { kind: 'skill', skillId: 'constructor' }
  save.hotbar[1] = { kind: 'item', itemId: 'toString' }
  save.inventory.pack = [entry]
  save.storage = [entry]
  save.groundItems = [{ ...save.player, remainingMs: 100, loot: { kind: 'item', ...entry } }]
  const restored = saved(createGame({ ...options, save }))
  expect(restored.hotbar.slice(0, 2)).toEqual([null, null])
  expect(restored.inventory.pack).toEqual([])
  expect(restored.storage).toEqual([])
  expect(restored.groundItems).toEqual([])
})

it('匯入拒絕原型鏈上的識別碼和字典鍵，仍接受一般未知識別碼', () => {
  const save = saved(start())
  for (const id of ['constructor', 'toString', '__proto__']) {
    const entry = { itemId: id, quantity: 1, enhancement: 0 }
    for (const changes of [
      { hotbar: [{ kind: 'skill', skillId: id }, ...save.hotbar.slice(1)] },
      { hotbar: [{ kind: 'item', itemId: id }, ...save.hotbar.slice(1)] },
      { inventory: { ...save.inventory, pack: [entry] } }, { storage: [entry] },
      { inventory: { ...save.inventory, equipment: { [id]: [null] } } },
      { inventory: { ...save.inventory, equipment: { weapon: [entry] } } },
      { inventory: { ...save.inventory, ammo: entry } },
      { groundItems: [{ ...save.player, remainingMs: 100, loot: { kind: 'item', ...entry } }] },
      { learnedSkills: [id] }, { form: { formId: id, remainingMs: 5 } },
      { companions: [{ kind: id, remainingMs: 5, power: 1, hp: 1 }] },
      { quests: { [id]: { state: 'done' } } }, { bossRespawns: { [id]: 100 } },
    ]) expect(parse({ ...save, ...changes }), JSON.stringify(changes)).toMatchObject({ ok: false, reason: 'invalid-structure' })
  }
  const unknown = roundTrip({ ...save, learnedSkills: ['gone'], bossRespawns: { 'hunt:field:12': 100 } })
  expect(createGame({ ...options, save: unknown }).snapshot().skills).toEqual([])
})

it('合併後超出安全整數的堆疊會使下次讀檔失敗，匯入前先拒絕', () => {
  const save = saved(start())
  const item = { itemId: 'green-potion', enhancement: 0, quantity: Number.MAX_SAFE_INTEGER }
  const duplicates = [item, { ...item, quantity: 1 }]
  for (const changes of [{ storage: duplicates }, { inventory: { ...save.inventory, pack: duplicates } }]) {
    expect(parse({ ...save, ...changes })).toMatchObject({ ok: false, reason: 'invalid-structure' })
  }
})

it('地面有整批裝備仍能卸裝、丟下、撿回，每次存出都能重開', () => {
  const save = saved(start())
  save.inventory.pack = []
  save.groundItems = [{ ...save.player, remainingMs: 15000, loot: { kind: 'item', itemId: 'hearth-ring', enhancement: 0, quantity: 4096 } }]
  const first = createGame({ ...options, save: roundTrip(save) })
  expect(first.dispatch({ type: 'unequip', slot: 'ring', index: 0 }).ok).toBe(true)
  const bare = resume(first)
  expect(bare.dispatch({ type: 'drop', itemId: 'hearth-ring' }).ok).toBe(true)
  const dropped = resume(bare)
  expect(saved(dropped).groundItems).toHaveLength(2)
  for (const groundItemId of [1, 2]) {
    expect(dropped.dispatch({ type: 'pick-up', groundItemId }).ok).toBe(true)
    dropped.advance(100)
  }
  const final = saved(resume(dropped))
  expect(final.groundItems.map(entry => entry.loot)).toEqual([save.groundItems[0]!.loot])
  expect(final.inventory.pack).toEqual([{ itemId: 'hearth-ring', enhancement: 0, quantity: 1 }])
})

it('背包與穿戴合計達整批可丟上限，卸裝後仍能丟下並重讀', () => {
  const save = saved(start())
  save.inventory.equipment = { ring: [{ itemId: 'hearth-ring', enhancement: 0 }, null] }
  const ring = { itemId: 'hearth-ring', quantity: 4095, enhancement: 0 }
  save.inventory.pack = [ring]
  const game = createGame({ ...options, save: roundTrip(save) })
  expect(game.dispatch({ type: 'unequip', slot: 'ring', index: 0 }).ok).toBe(true)
  const bare = resume(game)
  expect(bare.dispatch({ type: 'drop', itemId: 'hearth-ring', quantity: 4096 }).ok).toBe(true)
  expect(saved(resume(bare)).groundItems[0]?.loot).toMatchObject({ itemId: 'hearth-ring', quantity: 4096 })
  ring.quantity = 4096
  expect(parse(save)).toMatchObject({ ok: false, reason: 'invalid-structure' })
})

it('卸除彈藥會超出安全整數的資料在匯入前拒絕', () => {
  const save = saved(start())
  const item = { itemId: 'ash-arrow', quantity: Number.MAX_SAFE_INTEGER, enhancement: 0 }
  save.inventory.pack = [item]
  save.inventory.ammo = { itemId: item.itemId, quantity: 1 }
  expect(parse(save)).toMatchObject({ ok: false, reason: 'invalid-structure' })
  save.inventory.pack[0]!.quantity -= 1
  const game = createGame({ ...options, save: roundTrip(save) })
  expect(game.dispatch({ type: 'unequip', slot: 'ammo' }).ok).toBe(true)
  expect(saved(resume(game)).inventory.pack[0]!.quantity).toBe(Number.MAX_SAFE_INTEGER)
})


it('倉庫已有整數上限的堆疊，背包仍可有同種物品，超量存入被拒且兩邊可重讀', () => {
  const save = saved(start())
  save.player = { mapId: 'town', x: 14, y: 9 }
  save.storage = [{ itemId: 'green-potion', enhancement: 0, quantity: Number.MAX_SAFE_INTEGER }]
  const game = createGame({ ...options, save: roundTrip(save) })
  expect(game.dispatch({ type: 'deposit', itemId: 'green-potion', quantity: 1 })).toEqual({ ok: false, reason: 'invalid-quantity' })
  expect(saved(resume(game))).toEqual(save)
})
