import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { Game } from './game'
import { parseMap } from './map'
import { STEP_MS } from './timing'
import { collect, collectUntil, createGameWithInventory, monsterKind, noGear, scriptedRandom, spellSkillIds, statusSkillIds, type TestGameOptions, wearing } from './test-support'

/** 智力 16（魔法傷害 +3）、其餘照測試職業的基礎值；防禦 5、HP 110、MP 34。 */
const casterPoints = { str: 2, dex: 0, con: 2, int: 8, spi: 0 } as const
/** 打不死也不還手的靶；防禦 50，證明法術不吃防禦。 */
const dummy = monsterKind({ maxHp: 500, defense: 50, attackIntervalMs: 60_000 })
const row = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 3, y: 0 } }])

function caster(kind: MonsterKind = dummy, options: TestGameOptions = {}, worn: Parameters<typeof wearing>[0] | null = null, map = row): Game {
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...(worn ? wearing(worn) : noGear) }, { monsterKinds: { dummy: kind }, random: scriptedRandom(0.5), points: casterPoints, learned: [...spellSkillIds, ...statusSkillIds], ...options })
  game.dispatch({ type: 'attack', monsterId: 1 })
  return game
}

function cast(game: Game, skillId: string, slot = 0) {
  game.dispatch({ type: 'set-hotbar', slot, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot })
}

const bolt = (damage: number, monsterId = 1) => ({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: monsterId }, hit: true, damage, magic: true })

describe('攻擊法術的傷害', () => {
  it('威力 20 加智力 16 的魔法傷害 3 = 23；不吃防禦 50、必中，只取一個變異亂數', () => {
    let draws = 0
    const next = scriptedRandom(0.5)
    const game = caster(dummy, { random: () => (draws += 1, next()) })

    expect(cast(game, 'firebolt')).toEqual({ ok: true })

    expect(game.drainEvents()).toStrictEqual([{ type: 'skill-used', skillId: 'firebolt', name: '火矢' }, bolt(23)])
    expect(draws).toBe(1)
    expect(game.snapshot().monsters[0]?.hp).toBe(477)
    expect(game.snapshot().character).toMatchObject({ mp: 29 })
  })

  it('變異在 0.9 到 1.1 之間：亂數 0 得 21（23 × 0.9）、亂數 0.75 得 24（23 × 1.05）', () => {
    const low = caster(dummy, { random: scriptedRandom(0) })
    const high = caster(dummy, { random: scriptedRandom(0.75) })
    cast(low, 'firebolt')
    cast(high, 'firebolt')

    expect([low, high].map(game => game.snapshot().monsters[0]?.hp)).toEqual([479, 476])
  })

  it('法杖的魔法傷害加成併入威力：杖 +3，威力 20 加 6 = 26', () => {
    const game = caster(dummy, {}, { weapon: 'staff' })
    cast(game, 'firebolt')

    expect(game.drainEvents()).toContainEqual(bolt(26))
  })

  it('目標的魔法抗性按階梯減免：抗性 3 減 9%（23 → 21），抗性 30 也只減到上限 60%（23 → 9）', () => {
    const resist3 = caster(monsterKind({ ...dummy, magicResist: 3 }))
    const resist30 = caster(monsterKind({ ...dummy, magicResist: 30 }))
    cast(resist3, 'firebolt')
    cast(resist30, 'firebolt')

    expect(resist3.drainEvents()).toContainEqual(bolt(21))
    expect(resist30.drainEvents()).toContainEqual(bolt(9))
  })

  it('必中：就算迴避高到物理攻擊打不中，法術照樣命中', () => {
    const game = caster(monsterKind({ ...dummy, dodge: 500 }), { random: scriptedRandom(0.99) })
    cast(game, 'firebolt')

    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'attack', hit: true, magic: true }))
  })

  it('打倒怪物照常給經驗與掉寶結算', () => {
    const game = caster(monsterKind({ ...dummy, maxHp: 20, exp: 10 }))
    cast(game, 'firebolt')

    const events = game.drainEvents()

    expect(events.map(event => event.type)).toEqual(['skill-used', 'attack', 'killed', 'exp-gained'])
    expect(game.snapshot().monsters).toEqual([])
  })

  it('範圍法術：目標圓內最多 2 隻（離中心近的先，各取一個亂數），圓外與超過上限的不受影響', () => {
    const map = parseMap(['..........'], { x: 0, y: 0 }, [
      { kind: 'dummy', at: { x: 4, y: 0 } },
      { kind: 'dummy', at: { x: 5, y: 0 } },
      { kind: 'dummy', at: { x: 6, y: 0 } },
      { kind: 'dummy', at: { x: 9, y: 0 } },
    ])
    let draws = 0
    const next = scriptedRandom(0.5)
    const game = caster(dummy, { random: () => (draws += 1, next()) }, null, map)
    game.dispatch({ type: 'attack', monsterId: 2 })

    cast(game, 'inferno')

    expect(game.drainEvents().filter(event => event.type === 'attack')).toEqual([bolt(13, 2), bolt(13, 1)])
    expect(draws).toBe(2)
    expect(game.snapshot().monsters.map(monster => monster.hp)).toEqual([487, 487, 500, 500])
  })
})

describe('指定怪物施法', () => {
  function firebolt(game: Game, monsterId: number) {
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'firebolt' } })
    return game.dispatch({ type: 'use-hotbar', slot: 0, monsterId })
  }

  it('指定的怪物已消失或視線受阻時，不改鎖定、不扣 MP，也不改打原目標', () => {
    const game = caster(dummy, {}, null, parseMap(['..#.......'], { x: 0, y: 0 }, [
      { kind: 'dummy', at: { x: 1, y: 0 } },
      { kind: 'dummy', at: { x: 4, y: 0 } },
    ]))
    expect(firebolt(game, 999)).toEqual({ ok: false, reason: 'monster-not-found' })
    expect(firebolt(game, 2)).toEqual({ ok: false, reason: 'no-line-of-sight' })
    expect(game.snapshot().player.target).toBe(1)
    expect(game.snapshot().character?.mp).toBe(34)
    expect(game.drainEvents()).toEqual([])
  })

  it.each([false, true])('沒有普攻目標時走到射程內才扣 MP，施法後不繼續追擊，硬直模式 %s', hitReactions => {
    const game = caster(dummy, { hitReactions }, null, parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 9, y: 0 } }]))
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    expect(firebolt(game, 1)).toEqual({ ok: true })
    expect(game.snapshot().character?.mp).toBe(34)
    expect(game.drainEvents()).toEqual([])
    game.advance(2000)
    const events = game.drainEvents()
    expect(events.filter(event => event.type === 'skill-used')).toEqual([{ type: 'skill-used', skillId: 'firebolt', name: '火矢', monsterId: 1 }])
    expect(events.filter(event => event.type === 'attack')).toEqual([bolt(23)])
    expect(game.snapshot().player).toMatchObject({ x: 3, y: 0, target: null })
    expect(game.snapshot().character?.mp).toBe(29)
  })

  it('重擊類法術也只對指定怪物出手', () => {
    const game = caster(dummy, {}, null, parseMap(['.....'], { x: 2, y: 0 }, [
      { kind: 'dummy', at: { x: 1, y: 0 } },
      { kind: 'dummy', at: { x: 3, y: 0 } },
    ]))
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'bolt' } })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0, monsterId: 2 })).toEqual({ ok: true })
    expect(game.drainEvents().filter(event => event.type === 'attack')).toMatchObject([{ target: { kind: 'monster', id: 2 } }])
    expect(game.snapshot().player.target).toBe(1)
  })

  it('指定另一隻怪物只對牠施法，保留原本的普攻目標', () => {
    const game = caster(dummy, {}, null, parseMap(['..........'], { x: 0, y: 0 }, [
      { kind: 'dummy', at: { x: 3, y: 0 } },
      { kind: 'dummy', at: { x: 5, y: 0 } },
    ]))
    expect(firebolt(game, 2)).toEqual({ ok: true })
    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'firebolt', name: '火矢', monsterId: 2 }, bolt(23, 2)])
    expect(game.snapshot().player.target).toBe(1)
  })
})

describe('施放條件', () => {
  it('隔著建築看不到：被拒，不扣 MP', () => {
    const walled = caster(dummy, {}, null, parseMap(['..#.......'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 4, y: 0 } }]))

    expect(cast(walled, 'firebolt')).toEqual({ ok: false, reason: 'no-line-of-sight' })
    expect(walled.snapshot().character).toMatchObject({ mp: 34 })
    expect(walled.drainEvents()).toEqual([])
  })

  it('射程外：先走到射程（6）內再施放，到了才扣 MP', () => {
    const far = caster(dummy, {}, null, parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 9, y: 0 } }]))

    expect(cast(far, 'firebolt')).toEqual({ ok: true })
    expect(far.snapshot().character).toMatchObject({ mp: 34 })
    expect(far.drainEvents()).toEqual([])
    const events = collectUntil(far, collected => collected.some(event => event.type === 'attack'))

    expect(events.filter(event => event.type === 'attack')).toEqual([bolt(23)])
    expect(far.snapshot().player).toMatchObject({ x: 3, y: 0 })
    expect(far.snapshot().character).toMatchObject({ mp: 29 })
  })

  it('未開啟受擊硬直時，法術追近只走到火矢射程，施放後保留站位', () => {
    const marked = monsterKind({ maxHp: 500, behaviour: 'aggressive', range: 10, sightRange: 10, attackIntervalMs: 60000 })
    const game = caster(marked, {}, null, parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 9, y: 0 } }]))
    expect(cast(game, 'firebolt')).toEqual({ ok: true })
    game.advance(2000)
    expect(game.snapshot().player).toMatchObject({ x: 3, y: 0, target: 1 })
    expect(game.snapshot().character?.mp).toBe(29)
  })

  it.each([false, true])('追近途中換到無效目標，依戰鬥模式處理待放的火矢，硬直模式 %s', hitReactions => {
    const game = caster(dummy, { hitReactions }, null, parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 9, y: 0 } }]))
    expect(cast(game, 'firebolt')).toEqual({ ok: true })
    expect(game.dispatch({ type: 'attack', monsterId: 999 })).toEqual({ ok: false, reason: 'monster-not-found' })
    game.advance(1200)
    expect(game.drainEvents().filter(event => event.type === 'skill-used')).toHaveLength(hitReactions ? 1 : 0)
    expect(game.snapshot().character?.mp).toBe(hitReactions ? 29 : 34)
  })

  it('MP 不足被拒，什麼都不發生', () => {
    const game = caster(dummy, { character: { mp: 4 } })

    expect(cast(game, 'firebolt')).toEqual({ ok: false, reason: 'not-enough-mp' })
    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().monsters[0]?.hp).toBe(500)
  })

  it('沉默擋法術、不擋技藝：被沉默時火矢被拒（silenced），重擊照常放', () => {
    const game = caster(dummy)
    cast(game, 'gag')

    expect(cast(game, 'firebolt')).toEqual({ ok: false, reason: 'silenced' })
    game.dispatch({ type: 'move', to: { x: 2, y: 0 } })
    game.advance(1000)
    game.dispatch({ type: 'attack', monsterId: 1 })
    expect(cast(game, 'smash', 1)).toEqual({ ok: true })
  })
})

describe('施法動作', () => {
  it('施放後 2 秒內不能再出手（任何技能與普通攻擊），時間到又可以；被打也不會中斷', () => {
    const biter = monsterKind({ behaviour: 'aggressive', sightRange: 9, attack: 10, attackIntervalMs: 500, maxHp: 500, defense: 50 })
    const game = caster(biter, { random: scriptedRandom(0.5) })
    cast(game, 'chant')
    game.drainEvents()

    expect(cast(game, 'chant')).toEqual({ ok: false, reason: 'casting' })
    expect(cast(game, 'mend', 1)).toEqual({ ok: false, reason: 'casting' })
    const during = collect(game, 2000 - STEP_MS)
    expect(during.filter(event => event.type === 'attack' && event.attacker.kind === 'player')).toEqual([])
    expect(during.some(event => event.type === 'attack' && event.attacker.kind === 'monster')).toBe(true)
    expect(cast(game, 'chant')).toEqual({ ok: false, reason: 'casting' })

    game.advance(STEP_MS)
    expect(cast(game, 'chant')).toEqual({ ok: true })
  })

  it('施法動作與普攻共用下次出手時間：詠唱後普通攻擊要等 2 秒', () => {
    const game = caster(dummy)
    game.advance(STEP_MS)
    game.dispatch({ type: 'move', to: { x: 2, y: 0 } })
    game.advance(1000)
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()
    cast(game, 'chant')
    game.drainEvents()

    const events = collect(game, 1900)
    expect(events.filter(event => event.type === 'attack')).toEqual([])
    expect(collect(game, 200).filter(event => event.type === 'attack')).toEqual([expect.objectContaining({ type: 'attack', attacker: { kind: 'player' } })])
  })
})

describe('治療與回魔', () => {
  it('治療量 = 基礎量 20 加智力階梯 3 = 23，補到上限為止；不吃裝備的魔法傷害（法杖不加）', () => {
    const hurt = caster(dummy, { character: { hp: 50 } }, { weapon: 'staff' })
    cast(hurt, 'mend')
    const nearFull = caster(dummy, { character: { hp: 100 } })
    cast(nearFull, 'mend')

    expect(hurt.drainEvents()).toContainEqual({ type: 'recovered', hp: 23, mp: 0 })
    expect(hurt.snapshot().character).toMatchObject({ hp: 73, mp: 31 })
    expect(nearFull.drainEvents()).toContainEqual({ type: 'recovered', hp: 10, mp: 0 })
    expect(nearFull.snapshot().character).toMatchObject({ hp: 110 })
  })

  it('回魔技能回復固定量、補到上限為止', () => {
    const game = caster(dummy, { character: { mp: 30 } })
    cast(game, 'siphon')

    expect(game.drainEvents()).toContainEqual({ type: 'recovered', hp: 0, mp: 4 })
    expect(game.snapshot().character).toMatchObject({ mp: 34, hp: 100 })
  })
})
