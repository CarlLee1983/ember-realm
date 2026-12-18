import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { Game } from './game'
import { parseMap, type MonsterSpawn } from './map'
import { STEP_MS } from './timing'
import { collect, collectUntil, createGameWithInventory, monsterKind, noGear, scriptedRandom, spellSkillIds, type TestGameOptions } from './test-support'

/** 追得到玩家但不出手的主動怪（出手間隔 60 秒），測試只看牠有沒有鎖定。 */
const watcher = monsterKind({ behaviour: 'aggressive', sightRange: 5, attackIntervalMs: 60_000, maxHp: 500, leashRange: 50 })
const biter = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 26, attackIntervalMs: 1000, maxHp: 500, leashRange: 50 })
const tonic = [{ itemId: 'tonic', quantity: 1 }]

const spawns = (...xs: readonly number[]): MonsterSpawn[] => xs.map(x => ({ kind: 'wolf', at: { x, y: 0 } }))

function hero(kind: MonsterKind, at: readonly number[], options: TestGameOptions = {}, rows: readonly string[] = ['..........']): Game {
  return createGameWithInventory(parseMap(rows, { x: 0, y: 0 }, spawns(...at)), { gold: 0, pack: tonic, ...noGear }, { monsterKinds: { wolf: kind }, random: scriptedRandom(0.5), learned: spellSkillIds, ...options })
}

function cast(game: Game, skillId: string, slot = 0) {
  game.dispatch({ type: 'set-hotbar', slot, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot })
}

const modeOf = (game: Game) => game.snapshot().monsters.map(monster => monster.mode)
const statusKinds = (game: Game) => game.snapshot().statuses.map(status => status.kind)
const ended = { type: 'status-ended', target: { kind: 'player' }, status: 'stealth' }
const rapidBuff = { type: 'buff-started', skillId: 'vanish', name: '消影', durationMs: 3000 }

describe('隱身：怪物的視野', () => {
  it('對照組：沒隱身時距離 4 的主動怪（視野 5）立刻鎖定玩家', () => {
    const game = hero(watcher, [4])
    game.advance(STEP_MS)

    expect(modeOf(game)).toEqual(['aggro'])
  })

  it('隱身後視野縮成貼身：距離 4 的怪不鎖定，距離 1 的才發現', () => {
    const far = hero(watcher, [4])
    const near = hero(watcher, [1])
    cast(far, 'vanish')
    cast(near, 'vanish')
    far.advance(1000)
    near.advance(STEP_MS)

    expect(statusKinds(far)).toEqual(['stealth'])
    expect(modeOf(far)).toEqual(['idle'])
    expect(modeOf(near)).toEqual(['aggro'])
  })

  it('看穿隱身的怪物不受影響：隱身了照樣鎖定距離 4 的玩家', () => {
    const game = hero({ ...watcher, seesThroughStealth: true }, [4])
    cast(game, 'vanish')
    game.advance(STEP_MS)

    expect(modeOf(game)).toEqual(['aggro'])
  })

  it('追擊中拉開距離後隱身：怪物失去鎖定、返回生成點', () => {
    const game = hero(watcher, [5])
    game.advance(STEP_MS)
    expect(modeOf(game)).toEqual(['aggro'])

    cast(game, 'vanish')
    game.advance(STEP_MS)

    expect(modeOf(game)).toEqual(['returning'])
  })

  it('已鎖定而且相鄰的怪物不放棄：隱身不能在被貼身時脫戰', () => {
    const game = hero(watcher, [1])
    game.advance(STEP_MS)
    expect(modeOf(game)).toEqual(['aggro'])

    cast(game, 'vanish')
    game.advance(500)

    expect(modeOf(game)).toEqual(['aggro'])
    expect(statusKinds(game)).toEqual(['stealth'])
  })
})

describe('隱身：解除與不解除', () => {
  it('出手攻擊就解除，並觸發 onBreak 的攻速增益（攻速 100 變 150）', () => {
    const game = hero(monsterKind({ maxHp: 500, attackIntervalMs: 60_000 }), [1])
    cast(game, 'vanish')
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'attack'))

    expect(events.map(event => event.type)).toEqual(['attack', 'status-ended', 'buff-started'])
    expect(events.slice(1)).toEqual([ended, rapidBuff])
    expect(statusKinds(game)).toEqual([])
    expect(game.snapshot().character?.derived.attackSpeed).toBe(150)
  })

  it('受到傷害就解除：怪物打中之後隱身結束、觸發攻速增益', () => {
    const game = hero(biter, [1])
    cast(game, 'vanish')
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'buff-started'))

    expect(events.map(event => event.type)).toEqual(['attack', 'status-ended', 'buff-started'])
    expect(events[0]).toMatchObject({ attacker: { kind: 'monster', id: 1 }, damage: 20 })
    expect(statusKinds(game)).toEqual([])
  })

  it('移動、用藥、耗 HP 都不解除隱身', () => {
    const game = hero(watcher, [9])
    cast(game, 'vanish')

    game.dispatch({ type: 'move', to: { x: 3, y: 0 } })
    game.advance(1500)
    game.dispatch({ type: 'use-item', itemId: 'tonic' })
    cast(game, 'siphon', 1)

    expect(game.snapshot().player.x).toBe(3)
    expect(game.snapshot().character?.hp).toBe(100)
    expect(statusKinds(game)).toEqual(['stealth'])
  })

  it('時間到期結束隱身不算被解除：不觸發 onBreak', () => {
    const game = hero(watcher, [9])
    cast(game, 'vanish')
    game.drainEvents()

    const events = collect(game, 5000)

    expect(events).toEqual([ended])
    expect(game.snapshot().buffs).toEqual([])
  })
})

describe('突襲：條件加成先讀再解除', () => {
  it('隱身中的突襲傷害三倍（13 → 39），之後隱身解除、攻速增益開始，下一次突襲沒有加成', () => {
    const game = hero(monsterKind({ maxHp: 500, attackIntervalMs: 60_000 }), [1])
    game.dispatch({ type: 'attack', monsterId: 1 })
    cast(game, 'vanish')
    game.drainEvents()

    cast(game, 'ambush', 1)
    const first = game.drainEvents()
    cast(game, 'ambush', 1)
    const second = game.drainEvents()

    expect(first).toEqual([
      { type: 'skill-used', skillId: 'ambush', name: '突襲' },
      { type: 'attack', skillId: 'ambush', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 39 },
      ended,
      rapidBuff,
    ])
    expect(second).toContainEqual(expect.objectContaining({ type: 'attack', damage: 13 }))
    expect(second.some(event => event.type === 'status-ended')).toBe(false)
  })
})

describe('位移', () => {
  const quiet = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
  const dashFrom = (kind: MonsterKind, at: readonly number[], target: number, rows?: readonly string[]) => {
    const game = hero(kind, at, {}, rows)
    game.dispatch({ type: 'attack', monsterId: target })
    game.drainEvents()
    return game
  }

  it('朝已鎖定的目標衝三格：瞬間到位，發出 dashed 事件', () => {
    const game = dashFrom(quiet, [6], 1)

    expect(cast(game, 'rush')).toEqual({ ok: true })

    expect(game.snapshot().player).toMatchObject({ x: 3, y: 0 })
    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'rush', name: '衝刺' }, { type: 'dashed', from: { x: 0, y: 0 }, to: { x: 3, y: 0 } }])
  })

  it('路上遇牆停在前一格、不穿牆', () => {
    const game = dashFrom(quiet, [6], 1, ['..#.......'])
    cast(game, 'rush')

    expect(game.snapshot().player).toMatchObject({ x: 1, y: 0 })
  })

  it('路上遇到被占的格子（別的怪物）停在前一格；不可走的水面也一樣', () => {
    const blocked = dashFrom(quiet, [2, 6], 2)
    const water = dashFrom(quiet, [6], 1, ['...~......'])
    cast(blocked, 'rush')
    cast(water, 'rush')

    expect(blocked.snapshot().player).toMatchObject({ x: 1, y: 0 })
    expect(water.snapshot().player).toMatchObject({ x: 2, y: 0 })
  })

  it('目標已經相鄰：原地不動、不發 dashed，技能照常算施放', () => {
    const game = dashFrom(quiet, [1], 1)

    expect(cast(game, 'rush')).toEqual({ ok: true })

    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0 })
    expect(game.drainEvents().some(event => event.type === 'dashed')).toBe(false)
    expect(game.snapshot().character).toMatchObject({ mp: 33 })
  })

  it('沒有鎖定目標被拒（no-target-in-range），不扣 MP', () => {
    const game = hero(quiet, [6])

    expect(cast(game, 'rush')).toEqual({ ok: false, reason: 'no-target-in-range' })
    expect(game.snapshot().character).toMatchObject({ mp: 34 })
  })

  it('位移不解除隱身', () => {
    const game = dashFrom(quiet, [6], 1)
    cast(game, 'vanish')
    cast(game, 'rush', 1)

    expect(game.snapshot().player).toMatchObject({ x: 3 })
    expect(statusKinds(game)).toEqual(['stealth'])
  })
})
