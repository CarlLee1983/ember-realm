import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap } from './map'
import { STEP_MS } from './timing'
import { collect, collectUntil, createGameWithInventory, createTestGame, monsterKind, noGear, scriptedRandom, statusSkillIds, testSkills, type TestGameOptions, wearing } from './test-support'

const map = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 1, y: 0 } }])
/** 防禦 6 的玩家被它打一下是 20 點（攻擊 26 − 防禦 6，亂數浮動 0）；第一次出手在 1010 毫秒。 */
const brute = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 26, attackIntervalMs: 1000, maxHp: 100 })

/** 數過亂數被取了幾次；順序固定時次數就是證據。 */
function counted(...values: number[]) {
  const next = scriptedRandom(...values)
  const calls = { count: 0 }
  return { calls, random: () => { calls.count += 1; return next() } }
}

function hero(options: TestGameOptions = {}, worn: Parameters<typeof wearing>[0] | null = null, kind: MonsterKind = brute): Game {
  return createGameWithInventory(map, { gold: 0, pack: [], ...(worn ? wearing(worn) : noGear) }, { monsterKinds: { wolf: kind }, random: scriptedRandom(0.5), learned: statusSkillIds, ...options })
}

function use(game: Game, ...skillIds: string[]) {
  for (const skillId of skillIds) {
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
  }
  game.drainEvents()
}

/** 推進到怪物第一次出手為止，回傳累積的事件。 */
const untilMonsterHits = (game: Game, count = 1) => collectUntil(game, found => found.filter(isMonsterAttack).length >= count)
const isMonsterAttack = (event: GameEvent) => event.type === 'attack' && event.attacker.kind === 'monster'
const hp = (game: Game) => game.snapshot().character?.hp

describe('受擊結算：減傷', () => {
  it('沒有任何防禦以外的效果時，傷害 = 攻擊 − 防禦（對照組），亂數只取命中與傷害浮動兩個', () => {
    const { random, calls } = counted(0.5)
    const game = hero({ random })

    const events = untilMonsterHits(game)

    expect(events).toEqual([{ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 20 }])
    expect(hp(game)).toBe(90)
    expect(calls.count).toBe(2)
  })

  it('百分比減傷在固定防禦之後：護符 3% 加鐵膚 22% = 25%，20 點變 15 點', () => {
    const game = hero({}, { necklace: 'charm' })
    use(game, 'ironhide')
    expect(game.snapshot().character?.derived.damageReduction).toBe(25)

    untilMonsterHits(game)

    expect(hp(game)).toBe(95)
  })

  it('減傷來源相加有上限 50%：加到 83% 也只減一半', () => {
    const game = hero({}, { necklace: 'charm' })
    use(game, 'bulwark')
    expect(game.snapshot().character?.derived.damageReduction).toBe(50)

    const events = untilMonsterHits(game)

    expect(events).toContainEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 10 })
    expect(hp(game)).toBe(100)
  })

  it('持續傷害（魔法路線）不吃防禦，但吃百分比減傷', () => {
    const game = hero({}, null, monsterKind({ maxHp: 100, attackIntervalMs: 60_000 }))
    use(game, 'bulwark', 'rot')

    game.advance(1000)

    expect(hp(game)).toBe(107)
  })
})

describe('護盾', () => {
  it('施放：吸收量 = 固定值 + 最大 HP 的比例（10 + 110 × 10%），快照顯示護盾值，時間不隨倍率縮放', () => {
    const game = hero({ rates: { exp: 50, gold: 50, drop: 50 } })

    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'ward' } })).toEqual({ ok: true })
    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'ward', name: '護壁' }, { type: 'status-applied', target: { kind: 'player' }, status: 'shield', durationMs: 5000 }])
    expect(game.snapshot().shield).toBe(21)
    expect(game.snapshot().statuses).toEqual([{ kind: 'shield', strength: 21, stacks: 1, remainingMs: 5000 }])
  })

  it('在減傷之後、扣 HP 之前吸收：先吸收再扣 HP，吸收完護盾移除', () => {
    const game = hero()
    use(game, 'ward')

    const events = untilMonsterHits(game, 2)

    expect(events).toEqual([
      { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 20 },
      { type: 'shield-absorbed', amount: 20, remaining: 1 },
      { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 20 },
      { type: 'shield-absorbed', amount: 1, remaining: 0 },
      { type: 'status-ended', target: { kind: 'player' }, status: 'shield' },
    ])
    expect(hp(game)).toBe(91)
    expect(game.snapshot().shield).toBe(0)
  })

  it('吸收的是減傷後的傷害：減傷 50% 時 20 點變 10 點，護盾 21 剩 11', () => {
    const game = hero()
    use(game, 'bulwark', 'ward')

    untilMonsterHits(game)

    expect(game.snapshot().shield).toBe(11)
    expect(hp(game)).toBe(110)
  })

  it('重施取吸收量較大者並刷新時間、不疊加；較小的不會把大的換掉', () => {
    const game = hero({}, null, monsterKind({ maxHp: 100, attackIntervalMs: 60_000 }))
    use(game, 'ward', 'ward')
    expect(game.snapshot().shield).toBe(21)

    game.advance(1000)
    use(game, 'aegis')
    expect(game.snapshot().statuses).toEqual([{ kind: 'shield', strength: 30, stacks: 1, remainingMs: 5000 }])

    use(game, 'sliver')
    expect(game.snapshot().statuses).toEqual([{ kind: 'shield', strength: 30, stacks: 1, remainingMs: 2000 }])
  })

  it('持續時間到了就消失，發出狀態結束事件', () => {
    const game = hero({}, null, monsterKind({ maxHp: 100, attackIntervalMs: 60_000 }))
    use(game, 'ward')

    const events = collect(game, 5000)

    expect(events).toEqual([{ type: 'status-ended', target: { kind: 'player' }, status: 'shield' }])
    expect(game.snapshot().shield).toBe(0)
  })

  it('持續傷害也被護盾吸收（先減傷再吸收）', () => {
    const game = hero({}, null, monsterKind({ maxHp: 100, attackIntervalMs: 60_000 }))
    use(game, 'bulwark', 'ward', 'rot')

    const events = collect(game, 1000)

    expect(events).toEqual([{ type: 'shield-absorbed', amount: 3, remaining: 18 }])
    expect(hp(game)).toBe(110)
  })

  it('護盾吸收完全部傷害時，睡著的玩家照樣被叫醒（受到傷害就醒）', () => {
    const game = hero()
    use(game, 'ward', 'drowse')

    const events = untilMonsterHits(game)

    expect(events.map(event => event.type)).toEqual(['attack', 'shield-absorbed', 'status-ended'])
    expect(events[2]).toEqual({ type: 'status-ended', target: { kind: 'player' }, status: 'sleep' })
  })
})

describe('反擊', () => {
  it('被近戰攻擊命中前依機率迴避並還擊：不扣 HP、不耗 MP，反擊傷害 = 近戰傷害 × 倍率；亂數依序取命中、傷害浮動、觸發、反擊傷害', () => {
    const { random, calls } = counted(0.5)
    const game = hero({ random, character: { mp: 10 } })
    use(game, 'riposte')
    calls.count = 0

    const events = untilMonsterHits(game)

    expect(events).toEqual([
      { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: false, damage: 0 },
      { type: 'counter-struck', monsterId: 1, damage: 26 },
    ])
    expect(calls.count).toBe(4)
    expect(hp(game)).toBe(110)
    expect(game.snapshot().character).toMatchObject({ mp: 13 })
    expect(game.snapshot().monsters[0]?.hp).toBe(74)
  })

  it('機率沒中就照常挨打，只多取一個觸發亂數；原本就沒打中時不判反擊', () => {
    const unlucky = counted(0.5, 0.5, 0.9)
    const game = hero({ random: unlucky.random })
    use(game, 'riposteMaybe')
    unlucky.calls.count = 0

    const events = untilMonsterHits(game)

    expect(events.map(event => event.type)).toEqual(['attack'])
    expect(hp(game)).toBe(90)
    expect(unlucky.calls.count).toBe(3)

    const missed = counted(0.99, 0.5, 0.0)
    const missGame = hero({ random: missed.random })
    use(missGame, 'riposte')
    missed.calls.count = 0
    const missEvents = untilMonsterHits(missGame)
    expect(missEvents).toEqual([{ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: false, damage: 0 }])
    expect(missed.calls.count).toBe(2)
  })

  it('條件：HP 比例低於門檻才觸發（沒觸發資格時不取觸發亂數）', () => {
    const healthy = counted(0.5)
    const full = hero({ random: healthy.random })
    use(full, 'riposteLow')
    healthy.calls.count = 0
    untilMonsterHits(full)
    expect(hp(full)).toBe(90)
    expect(healthy.calls.count).toBe(2)

    const wounded = hero({ character: { hp: 40 } })
    use(wounded, 'riposteLow')
    const events = untilMonsterHits(wounded)
    expect(events.map(event => event.type)).toEqual(['attack', 'counter-struck'])
    expect(hp(wounded)).toBe(46)
  })

  it('條件：手上武器類型要符合；徒手與不符的武器不觸發，雙手刃才觸發', () => {
    const sword = counted(0.5)
    const withSword = hero({ random: sword.random }, { weapon: 'sword' })
    use(withSword, 'riposteBlade')
    sword.calls.count = 0
    untilMonsterHits(withSword)
    expect(hp(withSword)).toBe(90)
    expect(sword.calls.count).toBe(2)

    const bare = hero()
    use(bare, 'riposteBlade')
    untilMonsterHits(bare)
    expect(hp(bare)).toBe(90)

    const withBlade = hero({}, { weapon: 'greatsword' })
    use(withBlade, 'riposteBlade')
    const events = untilMonsterHits(withBlade)
    expect(events.map(event => event.type)).toEqual(['attack', 'counter-struck'])
    expect(hp(withBlade)).toBe(110)
  })

  it('一次受擊最多反擊一次：兩個反應同時生效也只觸發第一個', () => {
    const { random, calls } = counted(0.5)
    const game = hero({ random })
    use(game, 'riposte', 'riposte2')
    calls.count = 0

    const events = untilMonsterHits(game)

    expect(events.filter(event => event.type === 'counter-struck')).toEqual([{ type: 'counter-struck', monsterId: 1, damage: 26 }])
    expect(calls.count).toBe(4)
  })

  it('反擊打死怪物：經驗與掉寶照常結算', () => {
    const loot = { entries: [], gold: { min: 5, max: 5, chance: 1 } }
    const game = hero({}, null, monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 26, attackIntervalMs: 1000, maxHp: 20, exp: 10, loot }))
    use(game, 'riposte')

    const events = untilMonsterHits(game)

    expect(events.map(event => event.type)).toEqual(['attack', 'counter-struck', 'killed', 'exp-gained', 'loot-dropped'])
    expect(game.snapshot().monsters).toEqual([])
    expect(hp(game)).toBe(110)
  })

  it('持續傷害不是近戰攻擊，不會觸發反擊', () => {
    const game = hero({}, null, monsterKind({ maxHp: 100, attackIntervalMs: 60_000 }))
    use(game, 'riposte', 'rot')

    const events = collect(game, 1000)

    expect(events).toEqual([])
    expect(hp(game)).toBe(104)
  })
})

describe('資料檢查', () => {
  const bad = (name: string, effect: unknown) => ({ ...testSkills, [name]: { name, description: name, mpCost: 1, cooldownMs: 0, effect } })
  const open = (skills: object) => () => createTestGame(map, { monsterKinds: { wolf: brute }, skills: skills as TestGameOptions['skills'] })

  it('狀態技能的持續時間、成功率、減速與持續傷害的強度要合理', () => {
    expect(open(bad('x', { kind: 'status', status: 'stun', target: 'enemy', durationMs: 0, successPercent: 100 }))).toThrow('持續時間')
    expect(open(bad('x', { kind: 'status', status: 'stun', target: 'enemy', durationMs: 1000, successPercent: 101 }))).toThrow('成功率')
    expect(open(bad('x', { kind: 'status', status: 'slow', target: 'enemy', durationMs: 1000, successPercent: 50 }))).toThrow('強度')
    expect(open(bad('x', { kind: 'status', status: 'dot', target: 'enemy', durationMs: 1000, strength: 0, successPercent: 50 }))).toThrow('強度')
  })

  it('護盾與反應的欄位要合理', () => {
    expect(open(bad('x', { kind: 'shield', durationMs: 1000, amount: 0 }))).toThrow('吸收量')
    expect(open(bad('x', { kind: 'buff', durationMs: 1000, reaction: { trigger: 'before-melee-hit', chance: 0, counterMultiplier: 1 } }))).toThrow('機率')
    expect(open(bad('x', { kind: 'buff', durationMs: 1000, reaction: { trigger: 'before-melee-hit', chance: 1, counterMultiplier: 0 } }))).toThrow('倍率')
    expect(open(bad('x', { kind: 'buff', durationMs: 1000, reaction: { trigger: 'before-melee-hit', chance: 1, counterMultiplier: 1, weaponTypes: ['nope'] } }))).toThrow('武器類型')
  })
})
