import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { collect, collectUntil, createGameWithCharacter, createTestGame, monsterKind, scriptedRandom } from './test-support'

const line = (...xs: number[]) => parseMap(['..........'], { x: 0, y: 0 }, xs.map(x => ({ kind: 'dummy', at: { x, y: 0 } })))

describe('怪物與快照', () => {
  it('快照列出生成點上的怪物，id 依生成點順序從 1 起', () => {
    const game = createTestGame(line(6, 8), { monsterKinds: { dummy: monsterKind() } })

    expect(game.snapshot().monsters).toEqual([
      { id: 1, kind: 'dummy', name: '木樁', behaviour: 'passive', boss: false, tame: false, hp: 40, maxHp: 40, x: 6, y: 0, mode: 'idle', statuses: [], casting: null },
      { id: 2, kind: 'dummy', name: '木樁', behaviour: 'passive', boss: false, tame: false, hp: 40, maxHp: 40, x: 8, y: 0, mode: 'idle', statuses: [], casting: null },
    ])
  })

  it('生成點引用不存在的怪物種類時建立失敗', () => {
    expect(() => createTestGame(line(6), { monsterKinds: {} })).toThrow('未知的怪物種類：dummy')
  })

  it('事件流：drainEvents 回傳凍結陣列並清空', () => {
    const game = createGameWithCharacter(line(1), { monsterKinds: { dummy: monsterKind() }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(20)

    const drained = game.drainEvents()

    expect(drained).toHaveLength(1)
    expect(Object.isFrozen(drained)).toBe(true)
    expect(Object.isFrozen(drained[0])).toBe(true)
    expect(Object.isFrozen((drained[0] as { attacker: object }).attacker)).toBe(true)
    expect(game.drainEvents()).toEqual([])
  })

  it('快照每一層（含怪物）都是凍結的，改快照不影響核心', () => {
    const game = createGameWithCharacter(line(6), { monsterKinds: { dummy: monsterKind() }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(2000)

    const unfrozen: string[] = []
    const visit = (value: unknown, path: string) => {
      if (typeof value !== 'object' || value === null) return
      if (!Object.isFrozen(value)) unfrozen.push(path)
      for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`)
    }
    visit(game.snapshot(), 'snapshot')
    expect(unfrozen).toEqual([])

    const before = game.snapshot().monsters[0]
    expect(() => {
      ;(before as { hp: number }).hp = 1
    }).toThrow(TypeError)
    game.advance(10)
    expect(game.snapshot().monsters[0]?.hp).toBe(before?.hp)
  })
})

describe('被動怪', () => {
  it('沒被攻擊時，玩家站在旁邊也不反擊', () => {
    const game = createGameWithCharacter(line(2), { monsterKinds: { dummy: monsterKind({ attack: 20, attackIntervalMs: 500 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })

    expect(collect(game, 10_000)).toEqual([])
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 2, hp: 40, mode: 'idle' })
    expect(game.snapshot().character?.hp).toBe(110)
  })

  it('被攻擊後鎖定玩家，在自己的間隔 2 秒後反擊', () => {
    const game = createGameWithCharacter(line(2), { monsterKinds: { dummy: monsterKind({ attack: 20 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const early = collect(game, 1900)
    expect(early.filter(event => event.type === 'attack' && event.attacker.kind === 'monster')).toEqual([])
    const later = collect(game, 400)

    expect(later).toContainEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 14 })
    expect(game.snapshot().character?.hp).toBe(96)
  })

  it('玩家走開時怪物追上去，追到相鄰格後反擊', () => {
    const game = createGameWithCharacter(line(6), { monsterKinds: { dummy: monsterKind({ attack: 20 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, events => events.some(event => event.type === 'attack'))
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })

    const events = collectUntil(game, found => found.some(event => event.type === 'attack' && event.attacker.kind === 'monster'))

    expect(events).toContainEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 14 })
    const monster = game.snapshot().monsters[0]
    expect(monster).toMatchObject({ mode: 'aggro', x: 1, y: 0 })
  })
})

describe('玩家死亡後的重生', () => {
  it('HP 歸零時發出 player-died 與 save-due，在城鎮重生點滿血復活，怪物解除鎖定', () => {
    const game = createGameWithCharacter(line(6), {
      monsterKinds: { dummy: monsterKind({ maxHp: 1000, attack: 200, attackIntervalMs: 1000 }) },
      random: scriptedRandom(0.5, 0.5),
    })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const events = collectUntil(game, found => found.some(event => event.type === 'player-died'))

    expect(events.at(-1)).toEqual({ type: 'save-due' })
    expect(events.at(-2)).toMatchObject({ type: 'player-died', mapId: 'main' })
    expect(events).toContainEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 194 })
    const { character, player, monsters } = game.snapshot()
    expect(character).toMatchObject({ hp: 110, mp: 34, level: 1, exp: 0 })
    expect(player).toMatchObject({ x: 0, y: 0, destination: null, target: null })
    expect(monsters[0]).toMatchObject({ mode: 'idle', x: 6 })
    expect(collect(game, 10_000)).toEqual([])
  })
})
