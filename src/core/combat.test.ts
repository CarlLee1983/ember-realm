import { describe, expect, it } from 'vitest'
import { STEP_MS, type Game } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { collect, collectUntil, createGameWithCharacter, createTestGame, monsterKind, scriptedRandom } from './test-support'
import type { GameEvent } from './events'

const line = (...xs: number[]) => parseMap(['..........'], { x: 0, y: 0 }, xs.map(x => ({ kind: 'dummy', at: { x, y: 0 } })))
const kinds = { dummy: monsterKind() }
const firstAttack = (events: readonly GameEvent[]) => events.some(event => event.type === 'attack')

const DIAGONAL = Math.SQRT2 + 1e-9

/** 每個 attack 事件發生時，出手者與目標之間的距離（以快照裡的位置計）。 */
function attackDistances(game: Game, ms: number): number[] {
  const distances: number[] = []
  for (let elapsed = 0; elapsed < ms; elapsed += STEP_MS) {
    game.advance(STEP_MS)
    const { player, monsters } = game.snapshot()
    for (const event of game.drainEvents()) {
      if (event.type !== 'attack') continue
      const id = event.attacker.kind === 'monster' ? event.attacker.id : event.target.kind === 'monster' ? event.target.id : 0
      const monster = monsters.find(candidate => candidate.id === id)
      if (monster) distances.push(Math.hypot(monster.x - player.x, monster.y - player.y))
    }
  }
  return distances
}

describe('攻擊指令', () => {
  it('斜向接近時走到相鄰格的格心才出手，不會在 1.5 格外就開打', () => {
    const map = parseMap(Array.from({ length: 8 }, () => '........'), { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 4, y: 4 } }])
    const game = createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind({ attack: 20, attackIntervalMs: 500 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const distances = attackDistances(game, 4000)

    expect(distances.length).toBeGreaterThan(3)
    expect(Math.max(...distances)).toBeLessThanOrEqual(DIAGONAL)
  })

  it('怪物追擊斜向走來時，同樣走到相鄰格才反擊', () => {
    const map = parseMap(Array.from({ length: 8 }, () => '........'), { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    const game = createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind({ attack: 20, attackIntervalMs: 500 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(100)
    game.dispatch({ type: 'move', to: { x: 6, y: 6 } })

    const distances = attackDistances(game, 6000)

    expect(distances.length).toBeGreaterThan(0)
    expect(Math.max(...distances)).toBeLessThanOrEqual(DIAGONAL)
  })

  it('斜角被牆擋住時不算相鄰：玩家無法出手，也不會穿角走過去', () => {
    const map = parseMap(['.#', '#.'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 1 } }])
    const game = createGameWithCharacter(map, { monsterKinds: kinds, random: scriptedRandom(0.5, 0.5) })

    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
    const events = collect(game, 5000)

    expect(events).toEqual([])
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 40, mode: 'idle' })
    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0 })
  })

  it('怪物也不能穿過牆角反擊：玩家換到被牆角隔開的斜角格，怪物先繞到正交相鄰格才出手', () => {
    const map = parseMap(['..', '.#'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 0, y: 1 } }])
    const game = createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind({ attack: 20 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, firstAttack)
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })

    const events = collectUntil(game, found => found.some(event => event.type === 'attack' && event.attacker.kind === 'monster'))

    expect(events).toContainEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 14 })
    expect(game.snapshot().player).toMatchObject({ x: 1, y: 0 })
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 0, y: 0 })
  })

  it('建角前被拒，目標不存在被拒', () => {
    const noCharacter = createTestGame(line(6), { monsterKinds: kinds })
    expect(noCharacter.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: false, reason: 'no-character' })

    const game = createGameWithCharacter(line(6), { monsterKinds: kinds })
    expect(game.dispatch({ type: 'attack', monsterId: 99 })).toEqual({ ok: false, reason: 'monster-not-found' })
    expect(game.snapshot().player.target).toBeNull()
  })

  it('角色走到怪旁的相鄰格停下，第一擊在固定亂數下命中並造成 13 點傷害', () => {
    const game = createGameWithCharacter(line(6), { monsterKinds: kinds, random: scriptedRandom(0.5, 0.5) })

    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
    expect(game.snapshot().player.target).toBe(1)
    const events = collectUntil(game, firstAttack)

    expect(events).toEqual([
      { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 13 },
    ])
    const { player, monsters } = game.snapshot()
    expect(player).toMatchObject({ x: 5, y: 0 })
    expect(monsters[0]).toMatchObject({ hp: 27, mode: 'aggro' })
    game.advance(500)
    expect(game.snapshot().player).toMatchObject({ x: 5, y: 0 })
  })

  it.each([
    ['浮動最低', 0, 11],
    ['浮動為零', 0.5, 13],
    ['浮動最高', 0.999, 15],
  ])('傷害 = 攻擊 − 防禦 加小幅亂數：%s', (_label, spreadRoll, damage) => {
    const game = createGameWithCharacter(line(1), { monsterKinds: kinds, random: scriptedRandom(0.5, spreadRoll) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(collectUntil(game, firstAttack)).toMatchObject([{ hit: true, damage }])
  })

  it('防禦遠高於攻擊時傷害最少 1', () => {
    const game = createGameWithCharacter(line(1), { monsterKinds: { dummy: monsterKind({ defense: 100 }) }, random: scriptedRandom(0.5, 0) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(collectUntil(game, firstAttack)).toMatchObject([{ hit: true, damage: 1 }])
  })

  it('未命中時傷害為 0、怪物血量不變', () => {
    const game = createGameWithCharacter(line(1), { monsterKinds: kinds, random: scriptedRandom(0.96, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(collectUntil(game, firstAttack)).toEqual([
      { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: false, damage: 0 },
    ])
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 40, mode: 'aggro' })
  })

  it.each([
    ['命中遠高於迴避：命中率上限 95%，亂數 0.94 仍命中', { dex: 2, str: 6, con: 4, int: 0, spi: 0 }, -50, 0.94, true],
    ['命中遠高於迴避：亂數 0.96 未命中', { dex: 2, str: 6, con: 4, int: 0, spi: 0 }, -50, 0.96, false],
    ['迴避遠高於命中：命中率下限 5%，亂數 0.04 仍命中', { dex: 2, str: 6, con: 4, int: 0, spi: 0 }, 100, 0.04, true],
    ['迴避遠高於命中：亂數 0.06 未命中', { dex: 2, str: 6, con: 4, int: 0, spi: 0 }, 100, 0.06, false],
  ])('%s', (_label, points, dodge, roll, hit) => {
    const game = createGameWithCharacter(line(1), {
      monsterKinds: { dummy: monsterKind({ dodge }) },
      random: scriptedRandom(roll, 0.5),
      points,
    })
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(collectUntil(game, firstAttack)).toMatchObject([{ hit }])
  })

  it('命中率由命中與迴避決定：命中 21 對迴避 0 的 2000 次出手，命中率落在 88% 到 94%', () => {
    const game = createGameWithCharacter(line(1), {
      monsterKinds: { dummy: monsterKind({ maxHp: 1_000_000, attackIntervalMs: 100_000_000 }) },
      random: mulberry32(7),
    })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const attacks = collect(game, 2_000_000).filter(event => event.type === 'attack')

    expect(attacks).toHaveLength(2000)
    const rate = attacks.filter(event => event.hit).length / attacks.length
    expect(rate).toBeGreaterThan(0.88)
    expect(rate).toBeLessThan(0.94)
  }, 30_000)

  it('普攻間隔固定 1 秒', () => {
    const game = createGameWithCharacter(line(1), { monsterKinds: { dummy: monsterKind({ attackIntervalMs: 100_000 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, firstAttack)

    expect(collect(game, 990)).toEqual([])
    expect(collect(game, 10)).toHaveLength(1)
    expect(collect(game, 1000)).toHaveLength(1)
  })

  it('下 move 指令會中斷攻擊：角色走開，不再出手，怪物血量維持', () => {
    const game = createGameWithCharacter(line(2), { monsterKinds: kinds, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, firstAttack)

    expect(game.dispatch({ type: 'move', to: { x: 0, y: 0 } })).toEqual({ ok: true })
    expect(game.snapshot().player.target).toBeNull()
    const events = collect(game, 3000)

    expect(events.filter(event => event.type === 'attack' && event.attacker.kind === 'player')).toEqual([])
    expect(game.snapshot().monsters[0]?.hp).toBe(27)
    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0 })
  })

  it('改下另一個 attack 指令會換目標', () => {
    const game = createGameWithCharacter(line(2, 8), { monsterKinds: kinds, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, firstAttack)

    game.dispatch({ type: 'attack', monsterId: 2 })
    expect(game.snapshot().player.target).toBe(2)
    const events = collectUntil(game, found => found.some(event => event.type === 'attack' && event.target.kind === 'monster' && event.target.id === 2))

    expect(events.filter(event => event.type === 'attack' && event.target.kind === 'monster' && event.target.id === 1)).toEqual([])
    expect(game.snapshot().monsters.map(monster => monster.hp)).toEqual([27, 27])
  })

  it('同一種子下戰鬥結果可重現，字面事件序列固定', () => {
    const fight = () => {
      const game = createGameWithCharacter(line(1), { monsterKinds: { dummy: monsterKind({ attack: 20, attackIntervalMs: 1500 }) }, random: mulberry32(42) })
      game.dispatch({ type: 'attack', monsterId: 1 })
      return collectUntil(game, events => events.some(event => event.type === 'killed'))
    }

    expect(fight()).toEqual(fight())
    expect(fight()).toEqual([
      { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 13 },
      { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 14 },
      { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 14 },
      { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 14 },
      { type: 'killed', monsterId: 1 },
      { type: 'exp-gained', amount: 10 },
    ])
  })
})
