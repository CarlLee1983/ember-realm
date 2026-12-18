import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { collect, createGameWithInventory, monsterKind, scriptedRandom, type TestGameOptions, noGear } from './test-support'

const map = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 6, y: 0 } }])
const bare = noGear

/** 技能放在第 1、2、3 格（smash、rally、guard）；0 號怪在隔壁，1 號怪在 6 格外。 */
function fighter(options: TestGameOptions = {}) {
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...bare }, { monsterKinds: { dummy: monsterKind() }, random: scriptedRandom(0.5, 0.5), learned: ['guard'], ...options })
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'smash' } })
  game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'skill', skillId: 'rally' } })
  game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'skill', skillId: 'guard' } })
  return game
}

describe('重擊', () => {
  it('對目前目標立刻出手：傷害乘倍數、扣 MP、進入冷卻', () => {
    const game = fighter()
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([
      { type: 'skill-used', skillId: 'smash', name: '重擊' },
      { type: 'attack', skillId: 'smash', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 26 },
    ])
    expect(game.snapshot().monsters[0]?.hp).toBe(14)
    expect(game.snapshot().character).toMatchObject({ mp: 26 })
    expect(game.snapshot().skills[0]).toMatchObject({ id: 'smash', cooldownRemainingMs: 5000 })
  })

  it('命中加成：一般攻擊會落空的亂數，重擊打得中', () => {
    const game = fighter({ random: scriptedRandom(0.93, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.drainEvents()).toContainEqual({ type: 'attack', skillId: 'smash', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 26 })
  })

  it('沒打中時傷害為 0；重擊算戰鬥，會讓被動怪反擊', () => {
    const game = fighter({ random: scriptedRandom(0.99, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.drainEvents()).toContainEqual({ type: 'attack', skillId: 'smash', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: false, damage: 0 })
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 40, mode: 'aggro' })
  })

  it('打倒目標時照常結算經驗', () => {
    const game = fighter({ monsterKinds: { dummy: monsterKind({ maxHp: 20, exp: 7 }) } })
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.drainEvents().map(event => event.type)).toEqual(['skill-used', 'attack', 'killed', 'exp-gained'])
    expect(game.snapshot().monsters.map(monster => monster.id)).toEqual([2])
    expect(game.snapshot().player.target).toBeNull()
  })

  it('沒有目標被拒，MP 與冷卻不變', () => {
    const game = fighter()

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-target-in-range' })

    expect(game.snapshot().character).toMatchObject({ mp: 34 })
    expect(game.snapshot().skills[0]).toMatchObject({ cooldownRemainingMs: 0 })
    expect(game.drainEvents()).toEqual([])
  })

  it('目標離得太遠：接受指令，MP 與冷卻先不動，走到相鄰才出手並扣 MP', () => {
    const game = fighter()
    game.dispatch({ type: 'attack', monsterId: 2 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ mp: 34 })
    expect(game.snapshot().skills[0]).toMatchObject({ cooldownRemainingMs: 0 })
    expect(game.drainEvents()).toEqual([])
    const events = collect(game, 5000)
    expect(events.find(event => event.type === 'skill-used')).toEqual({ type: 'skill-used', skillId: 'smash', name: '重擊' })
    expect(game.snapshot().player).toMatchObject({ x: 5, y: 0 })
    expect(game.snapshot().character).toMatchObject({ mp: 26 })
  })

  it('冷卻中被拒、MP 不扣；冷卻走完就能再用', () => {
    const game = fighter({ monsterKinds: { dummy: monsterKind({ maxHp: 500 }) } })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'on-cooldown' })
    expect(game.snapshot().character).toMatchObject({ mp: 26 })

    game.advance(4990)
    expect(game.snapshot().skills[0]).toMatchObject({ cooldownRemainingMs: 10 })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'on-cooldown' })
    game.advance(10)
    expect(game.snapshot().skills[0]).toMatchObject({ cooldownRemainingMs: 0 })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
  })

  it('MP 不足被拒：MP 不變、也不進入冷卻', () => {
    const game = fighter({ character: { mp: 7 } })
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'not-enough-mp' })

    expect(game.snapshot().character).toMatchObject({ mp: 7 })
    expect(game.snapshot().skills[0]).toMatchObject({ cooldownRemainingMs: 0 })
  })

  it('MP 剛好夠就能用', () => {
    const game = fighter({ character: { mp: 8 } })
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    expect(game.snapshot().character).toMatchObject({ mp: 0 })
  })
})

describe('增益', () => {
  it('攻擊增益：以含裝備的攻擊算百分比，到時結束並發出事件', () => {
    const game = fighter()

    expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([
      { type: 'skill-used', skillId: 'rally', name: '激勵' },
      { type: 'buff-started', skillId: 'rally', name: '激勵', durationMs: 3000 },
    ])
    expect(game.snapshot().character).toMatchObject({ mp: 24, derived: { meleeDamage: 22 } })
    expect(game.snapshot().buffs).toEqual([{ skillId: 'rally', name: '激勵', remainingMs: 3000 }])

    expect(collect(game, 2990)).toEqual([])
    expect(game.snapshot().buffs).toEqual([{ skillId: 'rally', name: '激勵', remainingMs: 10 }])
    expect(collect(game, 10)).toEqual([{ type: 'buff-ended', skillId: 'rally', name: '激勵' }])
    expect(game.snapshot().buffs).toEqual([])
    expect(game.snapshot().character?.derived.meleeDamage).toBe(15)
  })

  it('增益生效時普攻打得更痛，結束後恢復', () => {
    const game = fighter({ monsterKinds: { dummy: monsterKind({ maxHp: 200 }) } })
    game.dispatch({ type: 'use-hotbar', slot: 1 })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()

    game.advance(10)
    expect(game.drainEvents()).toContainEqual({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 20 })

    game.advance(3000)
    game.drainEvents()
    expect(collect(game, 1000)).toContainEqual({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 13 })
  })

  it('防禦增益：防禦加固定值，到時結束', () => {
    const game = fighter()

    game.dispatch({ type: 'use-hotbar', slot: 2 })

    expect(game.snapshot().character).toMatchObject({ mp: 28, derived: { defense: 11 } })
    game.advance(3000)
    expect(game.snapshot().character?.derived.defense).toBe(6)
    expect(game.drainEvents().map(event => event.type)).toEqual(['skill-used', 'buff-started', 'buff-ended'])
  })

  it('兩種增益可以同時存在', () => {
    const game = fighter()

    game.dispatch({ type: 'use-hotbar', slot: 1 })
    game.dispatch({ type: 'use-hotbar', slot: 2 })

    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 22, defense: 11 })
    expect(game.snapshot().buffs.map(buff => buff.skillId)).toEqual(['rally', 'guard'])
  })

  it('冷卻中不能重複施放，增益時間不被重置', () => {
    const game = fighter()
    game.dispatch({ type: 'use-hotbar', slot: 1 })
    game.advance(1000)

    expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: false, reason: 'on-cooldown' })
    expect(game.snapshot().buffs).toEqual([{ skillId: 'rally', name: '激勵', remainingMs: 2000 }])
  })

  it('增益時背包的穿戴比較也算進增益', () => {
    const game = createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'sword', quantity: 1 }], ...bare }, { monsterKinds: { dummy: monsterKind() } })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'rally' } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.snapshot().inventory.pack[0]?.statsIfEquipped).toMatchObject({ meleeDamage: 28 })
  })

  it('增益本身不算戰鬥：自然回復照常等待', () => {
    const game = fighter({ character: { hp: 50 } })

    game.dispatch({ type: 'use-hotbar', slot: 2 })
    game.advance(1000)

    expect(game.snapshot().character?.hp).toBe(56)
  })
})
