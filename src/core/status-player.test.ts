import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { STEP_MS } from './timing'
import { collect, createGameWithInventory, gearData, monsterKind, noGear, scriptedRandom, singleMapWorld, statusSkillIds, testClasses, testItems, testSkills, type TestGameOptions, wearing } from './test-support'

const map = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 1, y: 0 } }])
/** 玩家打不到、也不會被打的靶：測試只看玩家身上的狀態。 */
const quiet = monsterKind({ maxHp: 100, attackIntervalMs: 60_000 })
const biter = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 20, attackIntervalMs: 1000, maxHp: 100 })

function hero(kind: MonsterKind = quiet, options: TestGameOptions = {}, inventory: Parameters<typeof createGameWithInventory>[1] = { gold: 0, pack: [], ...noGear }): Game {
  return createGameWithInventory(map, inventory, { monsterKinds: { wolf: kind }, random: scriptedRandom(0.5), learned: statusSkillIds, ...options })
}

function use(game: Game, skillId: string) {
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot: 0 })
}

const onPlayer = (status: string, durationMs: number) => ({ type: 'status-applied', target: { kind: 'player' }, status, durationMs })
const playerEnded = (status: string) => ({ type: 'status-ended', target: { kind: 'player' }, status })

describe('玩家被控制', () => {
  it('被暈眩：快照列出狀態，使用任何技能都被拒（controlled），MP 與冷卻不動', () => {
    const game = hero()
    expect(use(game, 'jinx')).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'jinx', name: '咒縛' }, onPlayer('stun', 2000)])
    expect(game.snapshot().statuses).toEqual([{ kind: 'stun', strength: 0, stacks: 1, remainingMs: 2000 }])
    game.dispatch({ type: 'attack', monsterId: 1 })
    expect(use(game, 'smash')).toEqual({ ok: false, reason: 'controlled' })
    expect(use(game, 'ward')).toEqual({ ok: false, reason: 'controlled' })
    expect(game.snapshot().character).toMatchObject({ mp: 33 })
    expect(game.snapshot().skills.find(skill => skill.id === 'smash')?.cooldownRemainingMs).toBe(0)
  })

  it('被暈眩時不會自動普攻也不會走路，狀態一結束就恢復', () => {
    const game = hero()
    game.dispatch({ type: 'attack', monsterId: 1 })
    use(game, 'jinx')
    game.drainEvents()

    expect(collect(game, 1990)).toEqual([])
    const resumed = collect(game, STEP_MS)

    expect(resumed.map(event => event.type)).toEqual(['status-ended', 'attack'])
    expect(resumed[0]).toEqual(playerEnded('stun'))

    const walker = hero()
    use(walker, 'jinx')
    walker.dispatch({ type: 'move', to: { x: 8, y: 0 } })
    walker.advance(1990)
    expect(walker.snapshot().player.x).toBe(0)
    walker.advance(1000)
    expect(walker.snapshot().player.x).toBeCloseTo(5, 5)
  })

  it('睡著時被打到就醒（受傷解除）；醒的事件在攻擊之後', () => {
    const game = hero(biter)
    use(game, 'drowse')
    game.drainEvents()

    const events = collect(game, 1010)

    expect(events.map(event => event.type)).toEqual(['attack', 'status-ended'])
    expect(events[1]).toEqual(playerEnded('sleep'))
    expect(game.snapshot().statuses).toEqual([])
  })
})

describe('玩家被沉默', () => {
  it('只擋法術：標記為法術的技能被拒（silenced），技藝照常使用', () => {
    const game = hero()
    use(game, 'gag')
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(use(game, 'bolt')).toEqual({ ok: false, reason: 'silenced' })
    expect(game.snapshot().character).toMatchObject({ mp: 33 })
    expect(use(game, 'smash')).toEqual({ ok: true })
    expect(game.snapshot().character).toMatchObject({ mp: 25 })
  })

  it('沉默結束後法術又能用', () => {
    const game = hero()
    use(game, 'gag')
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(3000)

    expect(use(game, 'bolt')).toEqual({ ok: true })
  })
})

describe('玩家被減速', () => {
  it('攻擊速度與移動速度都降低（與攻速加成用同一組衍生數值），到期恢復', () => {
    const game = hero()
    use(game, 'hobble')

    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 50, moveSpeed: 50 })
    game.advance(4000)
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 100, moveSpeed: 100 })
  })

  it('先有加速增益再被減速：降的是含增益後的值（125 → 63、120 → 60）', () => {
    const game = hero()
    use(game, 'haste')
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 125, moveSpeed: 120 })

    use(game, 'hobble')

    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 63, moveSpeed: 60 })
  })

  it('走路與普攻間隔跟著變慢', () => {
    const walker = hero()
    use(walker, 'hobble')
    walker.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    walker.advance(1000)
    expect(walker.snapshot().player.x).toBeCloseTo(2.5, 5)

    const fighter = hero(quiet, {}, { gold: 0, pack: [], ...wearing({ weapon: 'sword' }) })
    use(fighter, 'hobble')
    fighter.dispatch({ type: 'attack', monsterId: 1 })
    const times: number[] = []
    for (let elapsed = 0; elapsed < 5100; elapsed += STEP_MS) {
      fighter.advance(STEP_MS)
      if (fighter.drainEvents().some(event => event.type === 'attack')) times.push(fighter.snapshot().timeMs)
    }
    expect(times).toEqual([10, 2010, 4010, 5010])
  })
})

describe('玩家受持續傷害', () => {
  it('每秒扣血、不吃防禦；時間到了結束', () => {
    const game = hero()
    use(game, 'rot')

    game.advance(1000)
    expect(game.snapshot().character).toMatchObject({ hp: 104 })
    game.advance(2000)

    expect(game.snapshot().character).toMatchObject({ hp: 92 })
    expect(game.snapshot().statuses).toEqual([])
  })

  it('持續傷害叫醒睡著的玩家', () => {
    const game = hero()
    use(game, 'rot')
    use(game, 'drowse')
    game.drainEvents()

    game.advance(1000)

    expect(game.drainEvents()).toEqual([playerEnded('sleep')])
    expect(game.snapshot().statuses.map(status => status.kind)).toEqual(['dot'])
    expect(game.snapshot().character).toMatchObject({ hp: 104 })
  })

  it('被持續傷害殺死：照常死亡懲罰與重生，身上的狀態清掉', () => {
    const game = hero(quiet, { character: { hp: 5 } })
    use(game, 'plague')
    game.drainEvents()

    const events = collect(game, 1000)

    expect(events.map(event => event.type)).toContain('player-died')
    expect(game.snapshot().statuses).toEqual([])
    expect(game.snapshot().character).toMatchObject({ hp: 110 })
  })
})

describe('玩家的狀態不存檔', () => {
  it('存出再讀入：被暈眩與護盾都視同結束', () => {
    const game = hero()
    use(game, 'ward')
    use(game, 'jinx')
    const save = game.save(new Date('2026-12-15T00:00:00.000Z'))
    if (!save) throw new Error('已建角的遊戲應該能存檔')

    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: { wolf: quiet }, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })

    expect(loaded.snapshot().statuses).toEqual([])
    expect(loaded.snapshot().shield).toBe(0)
  })
})

describe('快照', () => {
  it('玩家與怪物身上的狀態每一層都凍結，改快照不影響核心', () => {
    const game = hero()
    game.dispatch({ type: 'attack', monsterId: 1 })
    use(game, 'ward')
    use(game, 'chill')
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    game.advance(500)

    const unfrozen: string[] = []
    const visit = (value: unknown, path: string) => {
      if (typeof value !== 'object' || value === null) return
      if (!Object.isFrozen(value)) unfrozen.push(path)
      for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`)
    }
    visit(game.snapshot(), 'snapshot')
    expect(unfrozen).toEqual([])

    const { statuses, monsters } = game.snapshot()
    expect(() => {
      ;(statuses[0] as { strength: number }).strength = 1
    }).toThrow(TypeError)
    expect(monsters[0]?.statuses).toHaveLength(1)
    const monsterStatus = monsters[0]?.statuses[0] as { remainingMs: number }
    expect(() => {
      monsterStatus.remainingMs = 1
    }).toThrow(TypeError)
    game.advance(10)
    expect(game.snapshot().statuses).toEqual([{ kind: 'shield', strength: 21, stacks: 1, remainingMs: 4490 }])
    expect(game.snapshot().monsters[0]?.statuses).toEqual([{ kind: 'slow', strength: 50, stacks: 1, remainingMs: 3490 }])
  })
})
