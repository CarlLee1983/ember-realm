import { skills } from '../data/skills'
import { classes } from '../data/classes'
import { balanceStrategies } from '../data/balance-strategies'
import { adventureClasses, withExpeditionGear } from '../adventure'
import { itemArt, skillArt } from '../data/art'
import { townMap } from '../data/town-map'
import { ferryMap } from '../data/ferry-map'
import { keepMap } from '../data/keep-map'
import { testForms, testFormRules } from './test-forms'
import { expect, it, vi } from 'vitest'
import { items } from '../data/items'
import { createGame } from './game'
import { cast } from './test-companions'
import { parseMap } from './map'
import { collect, collectUntil, createGameWithCharacter, createGameWithInventory, gameOptionsOf, monsterKind, noGear, testSkills, testItems, type TestGameOptions } from './test-support'

const green = 'green-potion'
const courage = 'courage-potion'
const road = parseMap(['........................'], { x: 0, y: 0 })
function trial(options: TestGameOptions = {}, map = road) {
  const pack = [green, courage, 'transform-scroll-1', 'greater-green-potion'].map(itemId => ({ itemId, quantity: 3 }))
  return createGameWithInventory(map, { gold: 0, pack, ...noGear }, {
    items: { ...testItems, ...Object.fromEntries(Object.entries(items).filter(([id]) => pack.some(i => i.itemId === id))) }, ...options,
  })
}

it('從快捷欄喝綠色藥水扣一瓶，兩種速度各加 25、持續五分鐘', () => {
  const game = trial()
  game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'item', itemId: green } })
  expect(game.dispatch({ type: 'use-hotbar', slot: 2 })).toEqual({ ok: true })
  expect(game.snapshot().hotbar[2]).toMatchObject({ quantity: 2 })
  expect(game.snapshot().buffs).toEqual([{ skillId: 'item:green-potion', name: '綠色藥水', remainingMs: 300_000 }])
  expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 125, moveSpeed: 125 })
})

it('兩種藥效分開計時，同類刷新，恰好到期那一步已恢復原速', () => {
  const game = trial()
  const drink = (itemId: string) => expect(game.dispatch({ type: 'use-item', itemId })).toEqual({ ok: true })
  drink(green)
  game.advance(1000)
  drink(courage)
  game.advance(1000)
  drink(green)
  expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 150, moveSpeed: 150 })
  expect(game.snapshot().inventory.pack.slice(0, 2).map(i => i.quantity)).toEqual([1, 2])
  game.advance(299_000)
  expect(game.snapshot().buffs).toEqual([{ skillId: 'item:green-potion', name: '綠色藥水', remainingMs: 1000 }])
  game.advance(990)
  game.dispatch({ type: 'move', to: { x: 20, y: 0 } })
  game.advance(10)
  expect(game.snapshot().buffs).toEqual([])
  expect(game.snapshot().player.x).toBeCloseTo(0.05, 6)
})

it.each(['warden', 'rogue'])('變身後仍依本職判定勇氣藥水，拒絕不扣瓶 %s', classId => {
  const game = trial({ classId, forms: testForms, formRules: testFormRules })
  expect(game.dispatch({ type: 'use-item', itemId: 'transform-scroll-1', formId: 'beast' })).toEqual({ ok: true })
  const result = game.dispatch({ type: 'use-item', itemId: courage })
  expect(result).toEqual(classId === 'warden' ? { ok: true } : { ok: false, reason: 'item-wrong-class' })
  expect(game.snapshot().inventory.pack[1]?.quantity).toBe(classId === 'warden' ? 2 : 3)
  expect(game.dispatch({ type: 'use-item', itemId: green })).toEqual({ ok: true })
  expect(game.snapshot().character?.derived.attackSpeed).toBe(classId === 'warden' ? 180 : 155)
})

it('同組法術和藥水雙向覆蓋，不干涉職業加速', () => {
  const game = trial({ skills: { ...testSkills, 'swift-wind': skills['swift-wind'] }, learned: ['swift-wind'] })
  game.dispatch({ type: 'use-item', itemId: courage })
  game.dispatch({ type: 'use-item', itemId: green })
  game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'skill', skillId: 'swift-wind' } })
  expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: true })
  expect(game.snapshot().buffs.map(buff => buff.skillId)).toEqual(['item:courage-potion', 'swift-wind'])
  expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 150, moveSpeed: 150 })
  expect(game.dispatch({ type: 'use-item', itemId: 'greater-green-potion' })).toEqual({ ok: true })
  expect(game.snapshot().buffs.map(buff => buff.remainingMs)).toEqual([300_000, 900_000])
  expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 150, moveSpeed: 150 })
})

it('三地商人都備齊 14 種增益道具及 8 本增益書，每項只列一次', () => {
  const potions = Object.keys(items).filter(id => items[id]?.use?.kind === 'buff')
  expect(potions).toHaveLength(14)
  const spells = ['swift-wind', 'giant-strength', 'cats-grace', 'stone-skin', 'blade-blessing', 'clear-mind', 'life-bloom', 'arcane-fire']
  for (const skillId of spells) {
    expect(items['book-' + skillId]?.use).toEqual({ kind: 'learn-skill', skillId })
    expect(skillArt[skillId]).toBe('skills/' + skillId)
  }
  for (const itemId of [...potions, ...spells.map(id => 'book-' + id)]) {
    expect(itemArt[itemId]).toBe('items/' + itemId)
    for (const map of [townMap, ferryMap, keepMap]) {
      const stock = map.npcs.flatMap(npc => npc.role === 'merchant' ? npc.stock : [])
      expect(stock.filter(entry => entry.itemId === itemId)).toEqual([{ itemId, price: items[itemId]?.price }])
    }
  }
})

const specials = { warden: courage, ashhunter: 'wind-wafer', flamespeaker: 'star-nectar', smokewalker: 'shadow-dew', bladedancer: 'ember-wine', lampbearer: 'lamp-oil' }

const adventure = { classes: adventureClasses, items, skills }

it.each(Object.entries(specials))('正式冒險 %s 步行每格 240 毫秒，任一加速組都能切換跑步，雙加速只切換一次', (classId, special) => {
  for (const first of [green, special]) {
    const game = createGameWithCharacter(road, { ...adventure, classId, points: balanceStrategies[classId]!.creation })
    const attackSpeed = game.snapshot().character!.derived.attackSpeed
    const walk = (ms: number) => {
      const start = game.snapshot().player.x
      game.advance(ms)
      return game.snapshot().player.x - start
    }
    game.dispatch({ type: 'move', to: { x: 20, y: 0 } })
    expect(walk(240)).toBeCloseTo(1, 6)
    expect(game.dispatch({ type: 'use-item', itemId: first })).toEqual({ ok: true })
    expect(walk(1000)).toBeCloseTo(first === green || first === courage ? 6.25 : 6, 6)
    expect(game.dispatch({ type: 'use-item', itemId: first === green ? special : green })).toEqual({ ok: true })
    expect(walk(1000)).toBeCloseTo(classId === 'warden' ? 7.5 : 7.25, 6)
    expect(game.snapshot().character?.derived.attackSpeed).toBe(attackSpeed + (classId === 'warden' ? 50 : 45))
  }
})

it.each([[8, 9], [23, 24], [8, 23]])('正式冒險從 %i 走到 %i 準時站定在格心', (from, to) => {
  const lane = parseMap(['.'.repeat(30)], { x: from, y: 0 })
  const game = createGameWithCharacter(lane, adventure)
  game.dispatch({ type: 'move', to: { x: to, y: 0 } })
  game.advance((to - from) * 240 - 10)
  expect(game.snapshot().player.destination).toEqual({ x: to, y: 0 })
  game.advance(10)
  expect(game.snapshot().player).toMatchObject({ x: to, y: 0, destination: null })
})

it.each([[8, 9, 0], [9, 8, 0], [8, 9, 1], [9, 8, 1]])('正式冒險 %i 走向 %i，軸 %i 半格存檔對準所在格，重點目的地不折返', (from, to, axis) => {
  const point = (value: number) => axis === 0 ? { x: value, y: 0 } : { x: 0, y: value }
  const lane = parseMap(axis === 0 ? ['.'.repeat(10)] : Array(10).fill('.'), point(from))
  const game = createGameWithCharacter(lane, adventure)
  const move = () => game.dispatch({ type: 'move', to: point(to) })
  move()
  const savedAt = new Date('2026-12-14T00:00:00Z')
  game.advance(110)
  expect(game.save(savedAt)?.player).toMatchObject(point(from))
  game.advance(10)
  const save = game.save(savedAt)!
  expect(save.player).toMatchObject(point(9))
  expect(createGame({ ...gameOptionsOf(lane, adventure), save }).snapshot().player).toMatchObject(point(9))
  move()
  game.advance(10)
  expect(game.save(savedAt)?.player).toMatchObject(point(to))
  game.advance(110)
  expect(game.snapshot().player).toMatchObject({ ...point(to), destination: null })
})

it.each(['....#', '....~..'])('正式冒險連點不可達的 %s 也會走到最近的落腳處', line => {
  const game = createGameWithCharacter(parseMap([line], { x: 0, y: 0 }), adventure)
  for (let click = 0; click < 12; click++) {
    game.dispatch({ type: 'move', to: { x: line.length - 1, y: 0 } })
    game.advance(60)
  }
  expect(game.snapshot().player).toMatchObject({ x: 3, y: 0, destination: null })
})

it('正式冒險走到四分之一格才喝綠水，連點多格的同一個終點不折返', () => {
  const lane = parseMap(['.'.repeat(12)], { x: 8, y: 0 })
  const game = createGameWithCharacter(lane, adventure)
  const move = () => game.dispatch({ type: 'move', to: { x: 11, y: 0 } })
  move()
  game.advance(60)
  move()
  expect(game.dispatch({ type: 'use-item', itemId: green })).toEqual({ ok: true })
  game.advance(40)
  expect(game.save(new Date('2026-12-14T00:00:00Z'))?.player.x).toBe(9)
  game.advance(120)
  move()
  game.advance(280)
  expect(game.snapshot().player).toMatchObject({ x: 11, y: 0, destination: null })
})

it('冒險讀取舊角色套用步行節奏，存下加速再讀取仍能跑步', () => {
  const legacy = createGameWithCharacter(road, { classes: withExpeditionGear(classes), items, skills })
  const savedAt = new Date('2026-12-14T00:00:00Z')
  const options = gameOptionsOf(road, adventure)
  const game = createGame({ ...options, save: legacy.save(savedAt)! })
  game.dispatch({ type: 'move', to: { x: 20, y: 0 } })
  game.advance(240)
  expect(game.snapshot().player.x).toBeCloseTo(1, 6)
  expect(game.dispatch({ type: 'use-item', itemId: green })).toEqual({ ok: true })
  const loaded = createGame({ ...options, save: game.save(savedAt)! })
  const start = loaded.snapshot().player.x
  loaded.dispatch({ type: 'move', to: { x: 20, y: 0 } })
  loaded.advance(1000)
  expect(loaded.snapshot().player.x - start).toBeCloseTo(6.25, 6)
})

it('舊角色讀檔後變身只套用形態加成，喝綠水才跑步', () => {
  const pack = ['transform-scroll-1', green].map(itemId => ({ itemId, quantity: 1 }))
  const game = createGameWithInventory(road, { gold: 0, pack, ...noGear }, adventure)
  expect(game.dispatch({ type: 'use-item', itemId: 'transform-scroll-1', formId: 'ash-moth' })).toEqual({ ok: true })
  game.dispatch({ type: 'move', to: { x: 20, y: 0 } })
  game.advance(240)
  expect(game.snapshot().player.x).toBeCloseTo(1.4, 6)
  expect(game.dispatch({ type: 'use-item', itemId: green })).toEqual({ ok: true })
  game.advance(1000)
  expect(game.snapshot().player.x).toBeCloseTo(1.4 + 8.25, 6)
})

it('疾行術取代綠水，法術到期仍靠職業加速跑步，最後一組到期立即改為步行', () => {
  const pack = [green, 'star-nectar'].map(itemId => ({ itemId, quantity: 1 }))
  const game = createGameWithInventory(road, { gold: 0, pack, ...noGear }, {
    ...adventure, classId: 'flamespeaker', points: balanceStrategies.flamespeaker!.creation,
    character: { level: 4 }, learned: ['swift-wind'],
  })
  expect(game.dispatch({ type: 'use-item', itemId: green })).toEqual({ ok: true })
  expect(cast(game, 'swift-wind')).toEqual({ ok: true })
  game.dispatch({ type: 'move', to: { x: 20, y: 0 } })
  game.advance(1000)
  expect(game.snapshot().player.x).toBeCloseTo(6.25, 6)
  expect(game.dispatch({ type: 'use-item', itemId: 'star-nectar' })).toEqual({ ok: true })
  game.advance(179_000)
  expect(game.snapshot().buffs.map(b => b.skillId)).toEqual(['item:star-nectar'])
  game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
  game.advance(1000)
  expect(game.snapshot().player.x).toBeCloseTo(14, 6)
  game.advance(119_990)
  game.dispatch({ type: 'move', to: { x: 20, y: 0 } })
  game.advance(10)
  expect(game.snapshot().buffs).toEqual([])
  expect(game.snapshot().player.x).toBeCloseTo(10 / 240, 6)
})

it('正式冒險各帶三瓶綠水與三份專用加速，焰語者補足魔水，保留原有欄位', () => {
  const trialClasses = withExpeditionGear(classes)
  for (const [id, itemId] of Object.entries(specials)) {
    const kit = trialClasses[id]!.starterKit
    const original = classes[id]!.starterKit
    const supplies = id === 'flamespeaker' ? [
      { itemId: 'hp-potion', quantity: 2 }, { itemId: 'hearth-cake', quantity: 3 },
      { itemId: 'mp-potion', quantity: 40 }, { itemId: 'return-scroll', quantity: 1 },
      { itemId: 'ember-waymark', quantity: 1 },
    ] : original.items
    expect(kit.items).toMatchObject([...supplies, { itemId: green, quantity: 3 }, { itemId, quantity: 3 }])
    const expected = [...original.hotbar]
    expected[2] = { kind: 'item', itemId: green }
    expected[6] = { kind: 'item', itemId }
    expect(kit.hotbar).toEqual(expected)
    expect(items[itemId]?.classRestriction).toEqual([id])
  }
})

const arena = parseMap(['....'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
const dummy = monsterKind({ maxHp: 10000, attack: 0 })
const attacks = (game: ReturnType<typeof trial>, ms: number) =>
  collect(game, ms).filter(event => event.type === 'attack' && event.attacker.kind === 'player').length

it.each([
  { drinks: [], distance: 5, strikes: 8 },
  { drinks: [green], distance: 6.25, strikes: 10 },
  { drinks: [green, courage], distance: 7.5, strikes: 12 },
  { drinks: [green, courage, 'transform-scroll-1'], distance: 10, strikes: 16 },
])('實際走一秒 $distance 格、八秒出手 $strikes 次，最多兩倍速', ({ drinks, distance, strikes }) => {
  const options = {
    forms: { ...testForms, beast: { ...testForms.beast, modifiers: { attackSpeed: 80, moveSpeed: 80 } } },
    formRules: testFormRules,
  }
  const walker = trial(options)
  const fighter = trial({ ...options, monsterKinds: { dummy } }, arena)
  for (const game of [walker, fighter]) {
    for (const itemId of drinks) expect(game.dispatch({ type: 'use-item', itemId, formId: 'beast' })).toEqual({ ok: true })
  }
  walker.dispatch({ type: 'move', to: { x: 20, y: 0 } })
  walker.advance(1000)
  expect(walker.snapshot().player.x).toBeCloseTo(distance, 6)
  fighter.dispatch({ type: 'attack', monsterId: 1 })
  expect(attacks(fighter, 8000)).toBe(strikes)
})

it('喝藥不重置已開始的出手間隔', () => {
  const game = trial({ monsterKinds: { dummy } }, arena)
  game.dispatch({ type: 'attack', monsterId: 1 })
  expect(attacks(game, 500)).toBe(1)
  game.dispatch({ type: 'use-item', itemId: green })
  expect(attacks(game, 500)).toBe(0)
  expect(attacks(game, 10)).toBe(1)
  expect(attacks(game, 800)).toBe(1)
})

it('死亡清除兩種藥效', () => {
  const killer = monsterKind({ behaviour: 'aggressive', attack: 1000, hit: 100 })
  const game = trial({ monsterKinds: { dummy: killer }, random: () => 0.5 }, arena)
  for (const itemId of [green, courage]) game.dispatch({ type: 'use-item', itemId })
  expect(game.snapshot().buffs).toHaveLength(2)
  const events = collectUntil(game, events => events.some(e => e.type === 'player-died'), 5000)
  expect(events.some(e => e.type === 'player-died')).toBe(true)
  expect(game.snapshot().buffs).toEqual([])
})

it('一般新角色有兩瓶快捷藥，保留第八格，閱讀地圖不扣除藥效倒數', async () => {
  const { starterKit } = withExpeditionGear(classes).warden
  expect(starterKit.items).toContainEqual({ itemId: green, enhancement: 0, quantity: 3 })
  expect(starterKit.hotbar[7]).toBeNull()
  let paused = true
  vi.stubGlobal('document', { querySelector: () => paused ? {} : null })
  try {
    const { playSession } = await import('../play-session')
    const game = playSession(trial())
    expect(game.dispatch({ type: 'use-item', itemId: green })).toEqual({ ok: true })
    game.advance(1000)
    expect(game.snapshot().buffs[0].remainingMs).toBe(300_000)
    paused = false
    game.advance(1000)
    expect(game.snapshot().buffs[0].remainingMs).toBe(299_000)
  } finally {
    vi.unstubAllGlobals()
  }
})
