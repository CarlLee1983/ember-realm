import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { collect, collectUntil, createGameWithCharacter, monsterKind, scriptedRandom } from './test-support'

const line = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])

function startFight(overrides: Parameters<typeof monsterKind>[0]) {
  const game = createGameWithCharacter(line, { monsterKinds: { dummy: monsterKind(overrides) }, random: scriptedRandom(0.5, 0.5) })
  game.dispatch({ type: 'attack', monsterId: 1 })
  return game
}

describe('自然回復', () => {
  it('脫戰：最後一次出手後滿 5 秒才開始，之後每秒依體質回復 6 點，不超過 HP 上限', () => {
    const game = startFight({ attack: 20, attackIntervalMs: 500 })
    collectUntil(game, events => events.some(event => event.type === 'killed'))
    const injured = game.snapshot().character?.hp ?? 0
    expect(injured).toBeLessThan(110)

    collect(game, 4990)
    expect(game.snapshot().character?.hp).toBe(injured)
    collect(game, 10)
    expect(game.snapshot().character?.hp).toBe(injured + 6)
    collect(game, 990)
    expect(game.snapshot().character?.hp).toBe(injured + 6)
    collect(game, 10)
    expect(game.snapshot().character?.hp).toBe(injured + 12)
    collect(game, 60_000)
    expect(game.snapshot().character?.hp).toBe(110)
  })

  it('戰鬥中不回復：持續互相出手 13 秒，HP 只減不增', () => {
    const game = startFight({ maxHp: 1000, attack: 20, attackIntervalMs: 7000 })

    const events = collect(game, 13_900)

    expect(events.filter(event => event.type === 'attack' && event.attacker.kind === 'monster')).toHaveLength(1)
    expect(game.snapshot().character?.hp).toBe(96)
  })

})
