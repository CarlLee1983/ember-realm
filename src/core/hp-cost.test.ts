import { describe, expect, it } from 'vitest'
import type { Game } from './game'
import { parseMap } from './map'
import { createGameWithInventory, monsterKind, noGear, scriptedRandom, spellSkillIds, statusSkillIds, type TestGameOptions } from './test-support'

/** 靶：血厚、防禦 2、不還手；站在玩家旁邊。 */
const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
const map = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])

function hero(options: TestGameOptions = {}): Game {
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, { monsterKinds: { dummy }, random: scriptedRandom(0.5), learned: [...spellSkillIds, ...statusSkillIds], ...options })
  game.dispatch({ type: 'attack', monsterId: 1 })
  return game
}

function cast(game: Game, skillId: string) {
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot: 0 })
}

describe('耗 HP 的技能', () => {
  it('出手成功時扣最大 HP 的 20%（110 → 88），傷害加上耗掉的 HP × 2：13 + 44 = 57', () => {
    const game = hero()

    expect(cast(game, 'bloodstrike')).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ hp: 88 })
    expect(game.drainEvents()).toEqual([
      { type: 'skill-used', skillId: 'bloodstrike', name: '耗血重擊' },
      { type: 'attack', skillId: 'bloodstrike', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 57 },
    ])
  })

  it('HP 不夠「消耗 + 1」就被拒、不致死：HP 22 被拒，HP 23 放得出來並剩 1 點', () => {
    const exactly = hero({ character: { hp: 22 } })
    const barely = hero({ character: { hp: 23 } })

    expect(cast(exactly, 'bloodstrike')).toEqual({ ok: false, reason: 'not-enough-hp' })
    expect(exactly.snapshot().character).toMatchObject({ hp: 22 })
    expect(exactly.drainEvents()).toEqual([])
    expect(cast(barely, 'bloodstrike')).toEqual({ ok: true })
    expect(barely.snapshot().character).toMatchObject({ hp: 1 })
  })

  it('固定值的耗 HP 一樣檢查：以血換魔要耗 10 點，HP 10 被拒、HP 11 放得出來', () => {
    const exactly = hero({ character: { hp: 10, mp: 0 } })
    const barely = hero({ character: { hp: 11, mp: 0 } })

    expect(cast(exactly, 'siphon')).toEqual({ ok: false, reason: 'not-enough-hp' })
    expect(cast(barely, 'siphon')).toEqual({ ok: true })
    expect(barely.snapshot().character).toMatchObject({ hp: 1, mp: 15 })
  })

  it('不被護盾吸收：有 30 點護盾時照扣 22 點 HP，護盾原封不動、也沒有吸收事件', () => {
    const game = hero()
    cast(game, 'aegis')
    game.drainEvents()

    cast(game, 'bloodstrike')

    expect(game.snapshot().character).toMatchObject({ hp: 88 })
    expect(game.snapshot().shield).toBe(30)
    expect(game.drainEvents().some(event => event.type === 'shield-absorbed')).toBe(false)
  })
})
