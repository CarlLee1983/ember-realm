import { describe, expect, it } from 'vitest'
import type { SkillDef } from '../data/skills'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { questKinds, questTestItems, questWorld, testQuests } from './test-quests'
import { cast, createCompanionGame } from './test-companions'
import { collect, collectUntil, monsterKind, noGear, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const arena = (spawns: Parameters<typeof parseMap>[2], options?: Parameters<typeof parseMap>[3]) => parseMap([row(14), row(14), row(14)], { x: 0, y: 1 }, spawns, options)
const attacksBy = (events: readonly GameEvent[], kind: 'companion' | 'monster' | 'player') => events.filter(event => event.type === 'attack' && event.attacker.kind === kind)
const order = (command: { companionId?: number | 'all'; order: Parameters<typeof orderOf>[0] }) => ({ type: 'companion-command' as const, companionId: command.companionId ?? 1, order: command.order })
const orderOf = (value: { kind: 'follow' } | { kind: 'hold' } | { kind: 'attack'; monsterId: number } | { kind: 'dismiss' }) => value

describe('同伴出手', () => {
  it('跟隨：玩家鎖定的怪，它也打；同一步先是玩家、再是同伴出手', () => {
    const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 5, y: 1 } }]), { monsterKinds: { dummy: monsterKind() }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()

    const events = collectUntil(game, found => attacksBy(found, 'companion').length > 0 && attacksBy(found, 'player').length > 0)

    expect(attacksBy(events, 'player')[0]).toEqual({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 13 })
    expect(attacksBy(events, 'companion')[0]).toEqual({ type: 'attack', attacker: { kind: 'companion', id: 1 }, target: { kind: 'monster', id: 1 }, hit: true, damage: 11 })
  })

  it('遠程同伴停在射程 4 格外出手，事件帶 ranged', () => {
    const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 9, y: 1 } }]), { monsterKinds: { dummy: monsterKind() }, random: scriptedRandom(0.5) })
    cast(game, 'bowman')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })

    const events = collectUntil(game, found => attacksBy(found, 'companion').length > 0)

    expect(attacksBy(events, 'companion')[0]).toMatchObject({ target: { kind: 'monster', id: 1 }, hit: true, damage: 11, ranged: true })
    expect(game.snapshot().companions[0]).toMatchObject({ x: 5 })
  })

  it('溫馴生物：視野內打玩家的溫馴生物它不打；玩家鎖定它時才一起打', () => {
    const calm = monsterKind({ tame: true, maxHp: 500, attack: 1, attackIntervalMs: 500 })
    const target = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
    const game = createCompanionGame(arena([{ kind: 'calm', at: { x: 3, y: 1 } }, { kind: 'target', at: { x: 9, y: 1 } }]), { monsterKinds: { calm, target }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'attack', monsterId: 1 })
    const locked = collectUntil(game, found => attacksBy(found, 'companion').length > 0)
    expect(attacksBy(locked, 'companion')[0]).toMatchObject({ target: { kind: 'monster', id: 1 } })

    game.dispatch({ type: 'attack', monsterId: 2 })
    game.drainEvents()
    const events = collect(game, 4000)

    expect(attacksBy(events, 'monster').some(event => event.type === 'attack' && event.target.kind === 'player')).toBe(true)
    expect(attacksBy(events, 'companion').every(event => event.type === 'attack' && event.target.kind === 'monster' && event.target.id === 2)).toBe(true)
  })
})

describe('擊殺歸屬', () => {
  const prey = monsterKind({ maxHp: 11, exp: 10, reputation: 3, loot: { entries: [{ itemId: 'shell', ratio: 4 }] } })

  it('同伴補刀：經驗、掉寶、聲望都算給玩家（倍率照常），掉落物落在怪物所在的格子', () => {
    const game = createCompanionGame(arena([{ kind: 'prey', at: { x: 6, y: 2 } }]), { monsterKinds: { prey }, random: scriptedRandom(0.5), rates: { exp: 3 } })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'killed'))

    expect(events.map(event => event.type)).toEqual(['attack', 'killed', 'exp-gained', 'loot-dropped', 'reputation-changed'])
    expect(events).toContainEqual({ type: 'exp-gained', amount: 30 })
    expect(game.snapshot().character).toMatchObject({ exp: 30, reputation: 3 })
    expect(game.snapshot().groundItems[0]).toMatchObject({ x: 6, y: 2 })
    expect(game.snapshot().companions[0]?.mode).toBe('attack')
  })

  it('等級任務：同伴補刀的擊殺使進度加一（與玩家自己擊殺同一條路）', () => {
    const game = createCompanionGame(questWorld(), { monsterKinds: questKinds, items: questTestItems, quests: testQuests, random: scriptedRandom(0.5), character: { level: 3 } }, { gold: 0, pack: [], ...noGear })
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    collectUntil(game, () => game.snapshot().mapId === 'fieldA')
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'quest-progress'))

    expect(events).toContainEqual({ type: 'quest-progress', questId: 'q-slay', name: '清掃獵場', current: 1, required: 2, done: false })
    expect(game.snapshot().quests.find(quest => quest.id === 'q-slay')?.progress).toBe(1)
  })
})

describe('範圍技能', () => {
  const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })

  it('玩家的範圍技能不傷同伴：自身圓裡有怪物也有同伴，只有怪物被打', () => {
    const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 2, y: 1 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5), learned: ['quake'] })
    cast(game, 'conjure')
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()

    cast(game, 'quake', 1)
    const events = game.drainEvents()

    expect(events.filter(event => event.type === 'attack').map(event => (event.type === 'attack' ? event.target : null))).toEqual([{ kind: 'monster', id: 1 }])
    expect(game.snapshot().companions[0]?.hp).toBe(40)
  })

  const shockwave: SkillDef = { name: '震波', description: '震波', mpCost: 0, cooldownMs: 0, shape: { kind: 'self-circle', radius: 3, maxTargets: 3 }, effect: { kind: 'magic-damage', power: 10 } }
  const wave = monsterKind({ behaviour: 'aggressive', sightRange: 6, maxHp: 500, attackIntervalMs: 1000, spells: [{ skill: shockwave, chance: 1, cooldownMs: 60_000 }] })

  it('怪物的範圍法術同時打到玩家與範圍內的同伴：同一則 monster-spell，離中心近的先結算（同伴站在玩家前面）', () => {
    const game = createCompanionGame(arena([{ kind: 'wave', at: { x: 3, y: 1 } }]), { monsterKinds: { wave }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'monster-spell'))

    const spell = events.find(event => event.type === 'monster-spell')
    expect(spell?.type === 'monster-spell' && spell.targets).toEqual([{ target: { kind: 'companion', id: 1 }, damage: 10 }, { target: { kind: 'player' }, damage: 10 }])
    expect(game.snapshot().companions[0]?.hp).toBe(30)
  })

  it('怪物的狀態法術：同伴不吃控制（只有玩家被暈），同伴照樣出手', () => {
    const stunwave: SkillDef = { name: '震懾', description: '震懾', mpCost: 0, cooldownMs: 0, shape: { kind: 'self-circle', radius: 3, maxTargets: 3 }, effect: { kind: 'status', status: 'stun', target: 'enemy', durationMs: 5000, successPercent: 100 } }
    const stunner = monsterKind({ behaviour: 'aggressive', sightRange: 6, maxHp: 500, attackIntervalMs: 1000, spells: [{ skill: stunwave, chance: 1, cooldownMs: 60_000 }] })
    const game = createCompanionGame(arena([{ kind: 'stunner', at: { x: 3, y: 1 } }]), { monsterKinds: { stunner }, random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.drainEvents()

    const events = collect(game, 4000)

    expect(events.filter(event => event.type === 'status-applied').map(event => (event.type === 'status-applied' ? event.target : null))).toEqual([{ kind: 'player' }])
    expect(attacksBy(events, 'companion').length).toBeGreaterThan(0)
  })
})

describe('快照', () => {
  it('同伴清單與名額整份深凍結；改動快照不影響之後的進行', () => {
    const run = (tamper: boolean) => {
      const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
      const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 6, y: 1 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
      cast(game, 'conjure')
      game.dispatch({ type: 'attack', monsterId: 1 })
      const { companions, companionSlots } = game.snapshot()
      if (tamper) {
        expect(Reflect.set(companions[0] ?? {}, 'hp', 1)).toBe(false)
        expect(Reflect.set(companions, 'length', 0)).toBe(false)
        expect(Reflect.set(companionSlots, 'used', 8)).toBe(false)
      }
      collect(game, 3000)
      return game.snapshot().companions
    }

    const frozen = run(true)
    expect(Object.isFrozen(frozen)).toBe(true)
    expect(frozen.every(Object.isFrozen)).toBe(true)
    expect(run(false)).toEqual(frozen)
  })
})

describe('亂數取用順序', () => {
  it('同伴出手取兩個（命中、傷害浮動）；怪物打同伴也取兩個，順序是玩家、同伴、怪物', () => {
    const draws: number[] = []
    const next = scriptedRandom(0.5)
    const random = () => {
      const value = next()
      draws.push(value)
      return value
    }
    const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 1000 })
    const game = createCompanionGame(arena([{ kind: 'dummy', at: { x: 9, y: 1 } }]), { monsterKinds: { dummy }, random })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })

    const first = collectUntil(game, found => attacksBy(found, 'companion').length > 0)
    expect(attacksBy(first, 'companion')).toHaveLength(1)
    expect(draws).toHaveLength(2)

    const later = collectUntil(game, found => attacksBy(found, 'monster').length > 0, 10_000)
    expect(attacksBy(later, 'monster')[0]).toMatchObject({ target: { kind: 'companion', id: 1 }, hit: true, damage: 3 })
    expect(order({ order: { kind: 'follow' } }).companionId).toBe(1)
    expect(draws).toHaveLength(2 * (attacksBy([...first, ...later], 'companion').length + 1))
  })
})
