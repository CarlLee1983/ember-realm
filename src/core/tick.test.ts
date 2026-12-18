import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { items } from '../data/items'
import { skills } from '../data/skills'
import { withExpeditionCapacity } from '../adventure'
import { createGame } from './game'
import { parseMap } from './map'
import { castOn, createAllyGame } from './test-allies'
import { cast } from './test-companions'
import { createGameWithInventory, gameOptionsOf, monsterKind, noGear, testClasses, testItems, testSkills } from './test-support'

const map = parseMap(['....'], { x: 0, y: 0 })
const lamp = {
  classes, items, skills, classId: 'lampbearer', points: { str: 0, dex: 0, con: 0, int: 7, spi: 8 },
  learned: ['life-bloom'], character: { level: 4, hp: 10, mp: 32, satiety: 0 },
}

it.each([0, 10])('回春術從施放起每秒一次，含到期共 30 次（施放時間 %i ms）', offset => {
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, lamp)
  game.advance(offset)
  expect(cast(game, 'life-bloom')).toEqual({ ok: true })
  game.advance(990)
  expect(game.snapshot().character?.hp).toBe(10)
  game.advance(29_000)
  expect(game.snapshot().character?.hp).toBe(39)
  game.advance(10)
  expect(game.snapshot().character?.hp).toBe(40)
  expect(game.snapshot().buffs).toEqual([])
  game.advance(1000)
  expect(game.snapshot().character?.hp).toBe(40)
})

it('回春術施放 750 ms 後續玩，250 ms 後補第一次，到期不漏補', () => {
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, lamp)
  expect(cast(game, 'life-bloom')).toEqual({ ok: true })
  game.advance(750)
  const resumed = createGame({ ...gameOptionsOf(map, lamp), save: game.save(new Date())! })
  resumed.advance(240)
  expect(resumed.snapshot().character?.hp).toBe(10)
  resumed.advance(10)
  expect(resumed.snapshot().character?.hp).toBe(11)
  resumed.advance(29_000)
  expect(resumed.snapshot().character?.hp).toBe(40)
})

it('同伴的增益也按施放時間回血，到期時補最後一次', () => {
  const game = createAllyGame(map, { skills: {
    bloom: { name: '回春', description: '兩秒內每秒補 1%', mpCost: 1, cooldownMs: 0, beneficiary: 'ally',
      effect: { kind: 'buff', durationMs: 2000, regenPercent: 1 } },
  }, learned: ['bloom'] })
  expect(cast(game, 'conjure')).toEqual({ ok: true })
  expect(cast(game, 'empower')).toEqual({ ok: true })
  game.advance(10)
  expect(castOn(game, 'bloom', 1)).toEqual({ ok: true })
  game.advance(990)
  expect(game.snapshot().companions[0]?.hp).toBe(40)
  game.advance(10)
  expect(game.snapshot().companions[0]?.hp).toBe(41)
  game.advance(1000)
  expect(game.snapshot().companions[0]).toMatchObject({ hp: 42, buffs: [] })
})

const arena = parseMap(['....'], { x: 1, y: 0 }, [
  { kind: 'dummy', at: { x: 0, y: 0 } }, { kind: 'dummy', at: { x: 2, y: 0 } },
])
const inventory = (quantity: number) => ({ gold: 0, pack: [{ itemId: 'shell', quantity }], ...noGear })

it('巨力藥劑最後 10 ms 指定攻擊，到期從 495/608 變成 495/596，出手前即中止鎖定', () => {
  const options = {
    classes: withExpeditionCapacity(testClasses), monsterKinds: { dummy: monsterKind() },
    items: { ...testItems, 'might-tonic': items['might-tonic']! }, random: () => 0.1,
  }
  const save = createGameWithInventory(arena, inventory(495), options).save(new Date())!
  const resumeEffects = { buffs: [{ skillId: 'item:might-tonic', remainingMs: 10 }], cooldowns: [] }
  const game = createGame({ ...gameOptionsOf(arena, options), save: { ...save, resumeEffects } })
  expect(game.snapshot().inventory).toMatchObject({ weight: 495, capacity: 608, load: 'heavy' })
  expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
  game.advance(10)
  expect(game.snapshot().inventory).toMatchObject({ weight: 495, capacity: 596, load: 'overloaded' })
  expect(game.snapshot().player.target).toBeNull()
  const events = game.drainEvents()
  expect(events.filter(e => e.type === 'encumbrance-changed')).toHaveLength(1)
  expect(events.filter(e => e.type === 'attack')).toEqual([])
})

function poisoned(quantity: number) {
  // 毒傷每秒 5 點，第五秒剛好擊殺，同時也是脫戰後第一次自然回復。
  const options = {
    character: { hp: 50 }, random: () => 0.1,
    monsterKinds: { dummy: monsterKind({ maxHp: 25, attackIntervalMs: 60_000, loot: { entries: [{ itemId: 'shell' }] } }) },
    skills: { ...testSkills, venom: { ...testSkills.venom!, effect: {
      kind: 'status', target: 'enemy', status: 'dot', strength: 5, durationMs: 5000, successPercent: 100,
    } } } as const, learned: ['venom'],
  }
  const save = createGameWithInventory(arena, inventory(quantity), options).save(new Date())!
  const game = createGame({ ...gameOptionsOf(arena, options), save, autoCollectLoot: true })
  expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
  expect(cast(game, 'venom')).toEqual({ ok: true })
  expect(game.dispatch({ type: 'move', to: { x: 1, y: 0 } })).toEqual({ ok: true })
  game.advance(4990)
  expect(game.snapshot().monsters[0]).toMatchObject({ id: 1, hp: 5 })
  expect(game.snapshot().inventory).toMatchObject({ weight: quantity, capacity: 90 })
  game.drainEvents()
  return game
}

it('毒傷掉落入袋，72/90 跨進超重，同一步阻止攻擊另一隻怪', () => {
  const game = poisoned(72)
  expect(game.dispatch({ type: 'attack', monsterId: 2 })).toEqual({ ok: true })
  game.advance(10)
  expect(game.snapshot().inventory).toMatchObject({ weight: 73, load: 'overloaded' })
  const events = game.drainEvents()
  expect(events.filter(e => e.type === 'encumbrance-changed')).toHaveLength(1)
  expect(events.filter(e => e.type === 'attack')).toEqual([])
  expect(game.snapshot().player.target).toBeNull()
})

it('毒傷掉落入袋，40/90 跨進過重，同一步停止自然回復', () => {
  const game = poisoned(40)
  game.advance(10)
  expect(game.snapshot().inventory).toMatchObject({ weight: 41, load: 'heavy' })
  expect(game.snapshot().character?.hp).toBe(50)
})

it('玩家手撿後從 40/90 變成 41/90，當步即停止自然回復', () => {
  const game = createGameWithInventory(map, inventory(41), { character: { hp: 50 } })
  expect(game.dispatch({ type: 'drop', itemId: 'shell', quantity: 1 })).toEqual({ ok: true })
  expect(game.dispatch({ type: 'pick-up', groundItemId: 1 })).toEqual({ ok: true })
  game.advance(10)
  expect(game.snapshot().inventory).toMatchObject({ weight: 41, load: 'heavy' })
  expect(game.snapshot().character?.hp).toBe(50)
})
