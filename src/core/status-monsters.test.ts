import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { Game } from './game'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { STEP_MS } from './timing'
import { collect, createGameWithCharacter, createGameWithInventory, monsterKind, scriptedRandom, statusSkillIds, testSkills, type TestGameOptions, wearing } from './test-support'
import type { Skills } from './skills'

/** 不還手的靶；要看怪物行動的測試自己給攻擊間隔。 */
const dummy = monsterKind({ maxHp: 100, attackIntervalMs: 60_000 })
const near = parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
const far = parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 6, y: 0 } }])

function arena(kind: MonsterKind = dummy, options: TestGameOptions = {}, map = near): Game {
  return createGameWithCharacter(map, { monsterKinds: { dummy: kind }, random: scriptedRandom(0.5), learned: statusSkillIds, ...options })
}

/** 選定 1 號怪、用技能，再取消選定（不然 advance 時會連帶普攻）。 */
function cast(game: Game, skillId: string) {
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
  const result = game.dispatch({ type: 'use-hotbar', slot: 0 })
  game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
  return result
}

const statusesOf = (game: Game) => game.snapshot().monsters[0]?.statuses
const applied = (status: string, durationMs: number, id = 1) => ({ type: 'status-applied', target: { kind: 'monster', id }, status, durationMs })
const ended = (status: string, id = 1) => ({ type: 'status-ended', target: { kind: 'monster', id }, status })
const monsterAttackTimes = (game: Game, ms: number): number[] => {
  const times: number[] = []
  for (let elapsed = 0; elapsed < ms; elapsed += STEP_MS) {
    game.advance(STEP_MS)
    if (game.drainEvents().some((event: GameEvent) => event.type === 'attack' && event.attacker.kind === 'monster')) times.push(game.snapshot().timeMs)
  }
  return times
}

describe('施加狀態', () => {
  it('技能對目標施加狀態：發出狀態施加事件，快照列出種類、強度與剩餘時間，被動怪被激怒', () => {
    const game = arena()

    expect(cast(game, 'stun')).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'stun', name: '暈擊' }, applied('stun', 3000)])
    expect(statusesOf(game)).toEqual([{ kind: 'stun', strength: 0, stacks: 1, remainingMs: 3000 }])
    expect(game.snapshot().monsters[0]?.mode).toBe('aggro')
  })

  it('持續時間到了結束，發出狀態結束事件；時間不隨倍率縮放', () => {
    const game = arena(dummy, { rates: { exp: 50, gold: 50, drop: 50 } })
    cast(game, 'stun')
    game.drainEvents()

    game.advance(2990)
    expect(statusesOf(game)).toEqual([{ kind: 'stun', strength: 0, stacks: 1, remainingMs: 10 }])
    game.advance(10)

    expect(statusesOf(game)).toEqual([])
    expect(game.drainEvents()).toEqual([ended('stun')])
  })

  it('成功率 = 技能基礎成功率 − 魔法抗性的階梯減免 − 該狀態的抗性，夾在 5% 到 95%', () => {
    const tries = (kind: MonsterKind, roll: number) => {
      const game = arena(kind, { random: scriptedRandom(roll) })
      cast(game, 'stun')
      return statusesOf(game)?.length
    }
    const resistant = monsterKind({ maxHp: 100, attackIntervalMs: 60_000, magicResist: 5 })

    expect(tries(dummy, 0.94)).toBe(1)
    expect(tries(dummy, 0.96)).toBe(0)
    expect(tries(resistant, 0.84)).toBe(1)
    expect(tries(resistant, 0.86)).toBe(0)
    expect(tries({ ...resistant, statusResist: { stun: 20 } }, 0.64)).toBe(1)
    expect(tries({ ...resistant, statusResist: { stun: 20 } }, 0.66)).toBe(0)
    expect(tries({ ...resistant, statusResist: { stun: 20 } }, 0.5)).toBe(1)
    expect(tries({ ...resistant, statusResist: { sleep: 90 } }, 0.86)).toBe(0)
    expect(tries({ ...resistant, magicResist: 99 }, 0.39)).toBe(1)
    expect(tries({ ...resistant, magicResist: 99 }, 0.41)).toBe(0)
    expect(tries({ ...resistant, magicResist: 99, statusResist: { stun: 100 } }, 0.04)).toBe(1)
    expect(tries({ ...resistant, magicResist: 99, statusResist: { stun: 100 } }, 0.06)).toBe(0)
  })

  it('免疫的怪物不吃那種狀態，其他狀態照吃', () => {
    const golem = monsterKind({ maxHp: 100, attackIntervalMs: 60_000, statusImmune: ['sleep'] })
    const game = arena(golem)

    cast(game, 'sleep')
    expect(statusesOf(game)).toEqual([])
    expect(game.drainEvents().map(event => event.type)).toEqual(['skill-used'])

    cast(game, 'stun')
    expect(statusesOf(game)?.map(status => status.kind)).toEqual(['stun'])
  })

  it('同種重複施放：取較強的強度、時間刷新、不疊層；不同種可以共存', () => {
    const game = arena()
    cast(game, 'chill')
    game.advance(1000)

    cast(game, 'frost')
    expect(statusesOf(game)).toEqual([{ kind: 'slow', strength: 60, stacks: 1, remainingMs: 3000 }])

    game.advance(1000)
    cast(game, 'chill')
    expect(statusesOf(game)).toEqual([{ kind: 'slow', strength: 60, stacks: 1, remainingMs: 4000 }])

    cast(game, 'venom')
    expect(statusesOf(game)?.map(status => status.kind)).toEqual(['slow', 'dot'])
  })

  it('控制結束後 3 秒內不吃同類控制（狀態沒有被施加、不發事件），過了就能再控；減速不受保護影響', () => {
    const game = arena()
    cast(game, 'stun')
    game.advance(3000)
    game.drainEvents()

    cast(game, 'sleep')
    expect(statusesOf(game)).toEqual([])
    cast(game, 'chill')
    expect(statusesOf(game)?.map(status => status.kind)).toEqual(['slow'])
    expect(game.drainEvents().filter(event => event.type === 'status-applied')).toEqual([applied('slow', 4000)])

    game.advance(2990)
    cast(game, 'stun')
    expect(statusesOf(game)?.map(status => status.kind)).toEqual(['slow'])
    game.advance(10)
    cast(game, 'stun')
    expect(statusesOf(game)?.map(status => status.kind)).toEqual(['slow', 'stun'])
  })

  it('範圍技能的狀態各目標各自判定；單次最大目標數與範圍規則照舊', () => {
    const map = parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 2, y: 0 } }, { kind: 'dummy', at: { x: 9, y: 0 } }])
    const skills: Skills = { ...testSkills, shout: { name: '震喝', description: '範圍暈眩', mpCost: 1, cooldownMs: 0, shape: { kind: 'self-circle', radius: 3, maxTargets: 5 }, effect: { kind: 'status', status: 'stun', target: 'enemy', durationMs: 2000, successPercent: 100 } } }
    const game = createGameWithCharacter(map, { monsterKinds: { dummy }, skills, random: scriptedRandom(0.5, 0.96), learned: ['shout'] })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'shout' } })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.snapshot().monsters.map(monster => monster.statuses.length)).toEqual([1, 0, 0])
  })
})

describe('持續傷害', () => {
  it('固定間隔（每秒）扣血，不疊層，時間到了結束；血量在整秒才變', () => {
    const game = arena()
    cast(game, 'venom')

    game.advance(990)
    expect(game.snapshot().monsters[0]?.hp).toBe(100)
    game.advance(10)
    expect(game.snapshot().monsters[0]?.hp).toBe(95)
    game.advance(1000)
    cast(game, 'venom')
    game.advance(2000)

    expect(game.snapshot().monsters[0]?.hp).toBe(80)
    game.advance(1000)
    expect(game.snapshot().monsters[0]?.hp).toBe(75)
    expect(statusesOf(game)).toEqual([])
  })

  it('持續傷害殺死怪物：經驗與掉寶照給', () => {
    const loot = { entries: [], gold: { min: 7, max: 7, chance: 1 } }
    const game = arena(monsterKind({ maxHp: 10, exp: 10, attackIntervalMs: 60_000, loot }))
    cast(game, 'venom')
    game.drainEvents()

    const events = collect(game, 2000)

    expect(events.map(event => event.type)).toEqual(['killed', 'exp-gained', 'loot-dropped'])
    expect(events[1]).toEqual({ type: 'exp-gained', amount: 10 })
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([{ kind: 'gold', amount: 7 }])
  })
})

describe.each(['stun', 'bind', 'freeze', 'sleep'])('無法行動（%s）的怪物', status => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 12, attack: 20, attackIntervalMs: 1000, moveSpeed: 3, maxHp: 100 })

  it('不移動：施放當下停在原地，狀態結束後才追上來', () => {
    const game = arena(wolf, {}, far)
    cast(game, status)

    game.advance(2900)
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 6, mode: 'aggro' })

    game.advance(200)
    game.advance(1000)
    expect(game.snapshot().monsters[0]?.x).toBeLessThan(6)
  })

  it('不攻擊：相鄰時整段期間沒有出手，計時暫停，結束後補完剩餘的間隔才出手', () => {
    const game = arena(wolf)
    cast(game, status)

    const times = monsterAttackTimes(game, 5000)

    expect(times[0]).toBe(3990)
  })
})

describe('減速', () => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 12, attack: 20, attackIntervalMs: 1000, moveSpeed: 3, maxHp: 100 })

  it('移動變慢：減速 50% 時一秒只走一半的距離', () => {
    const game = arena(wolf, {}, far)
    cast(game, 'chill')

    game.advance(1000)

    expect(game.snapshot().monsters[0]?.x).toBeCloseTo(4.5, 5)
  })

  it('攻擊間隔拉長：減速 50% 時第一次出手照舊、其後每次間隔 2 倍', () => {
    const game = arena(wolf)
    cast(game, 'chill')

    expect(monsterAttackTimes(game, 3100)).toEqual([1000, 3000])
  })

  it('沒有減速時間隔照舊（對照組）', () => {
    const game = arena(wolf)
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })

    expect(monsterAttackTimes(game, 3100).slice(0, 3)).toEqual([1010, 2010, 3010])
  })
})

describe('沉默與睡眠', () => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 12, attack: 20, attackIntervalMs: 1000, maxHp: 100 })

  it('沉默的怪物仍然近戰', () => {
    const game = arena(wolf)
    cast(game, 'hush')

    expect(monsterAttackTimes(game, 1100)).toEqual([1000])
  })

  it('睡眠被傷害解除：玩家打一下就醒，狀態結束事件在攻擊之後', () => {
    const game = arena()
    cast(game, 'sleep')
    game.drainEvents()
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.advance(STEP_MS)

    expect(game.drainEvents().map(event => event.type)).toEqual(['attack', 'status-ended'])
    expect(statusesOf(game)).toEqual([])
  })

  it('持續傷害也會叫醒睡眠中的怪物，持續傷害本身繼續', () => {
    const game = arena()
    cast(game, 'sleep')
    cast(game, 'venom')
    game.drainEvents()

    game.advance(1000)

    expect(game.drainEvents()).toEqual([ended('sleep')])
    expect(statusesOf(game)?.map(status => status.kind)).toEqual(['dot'])
  })

  it('暈眩被打不解除', () => {
    const game = arena()
    cast(game, 'stun')
    game.drainEvents()
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.advance(STEP_MS * 3)

    expect(game.drainEvents().map(event => event.type)).toEqual(['attack'])
    expect(statusesOf(game)?.map(status => status.kind)).toEqual(['stun'])
  })

  it('被打到而醒來之後，3 秒內再睡也被控制保護擋下', () => {
    const game = arena()
    cast(game, 'sleep')
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(STEP_MS)
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })

    cast(game, 'sleep')

    expect(statusesOf(game)).toEqual([])
  })
})

describe('特殊箭的附帶減速', () => {
  /** 數過亂數被取了幾次，用來確認沒命中與免疫時不多取亂數。 */
  const counted = (...values: number[]) => {
    const next = scriptedRandom(...values)
    const calls = { count: 0 }
    return { calls, random: () => { calls.count += 1; return next() } }
  }
  const archer = (random: TestGameOptions['random'], kind: MonsterKind = dummy) => {
    const game = createGameWithInventory(far, { gold: 0, pack: [], ...wearing({ weapon: 'bow' }, { itemId: 'fineArrow', quantity: 10 }) }, { monsterKinds: { dummy: kind }, random })
    game.dispatch({ type: 'attack', monsterId: 1 })
    return game
  }

  it('命中後依機率施加減速（持續時間與強度來自箭的資料），亂數順序是命中、傷害浮動、機率', () => {
    const { random, calls } = counted(0.5, 0.5, 0.2)
    const game = archer(random)

    const events = collect(game, STEP_MS)

    expect(events.filter(event => event.type === 'status-applied')).toEqual([applied('slow', 3000)])
    expect(statusesOf(game)).toEqual([{ kind: 'slow', strength: 30, stacks: 1, remainingMs: 3000 }])
    expect(calls.count).toBe(3)
  })

  it('機率沒中、沒命中、免疫都不減速；沒命中與免疫時不取機率亂數', () => {
    const roll = counted(0.5, 0.5, 0.3)
    const unlucky = archer(roll.random)
    collect(unlucky, STEP_MS)
    expect(statusesOf(unlucky)).toEqual([])
    expect(roll.calls.count).toBe(3)

    const missRoll = counted(0.99, 0.5, 0.2)
    const missed = archer(missRoll.random)
    collect(missed, STEP_MS)
    expect(statusesOf(missed)).toEqual([])
    expect(missRoll.calls.count).toBe(2)

    const immuneRoll = counted(0.5, 0.5, 0.2)
    const immune = archer(immuneRoll.random, monsterKind({ maxHp: 100, attackIntervalMs: 60_000, statusImmune: ['slow'] }))
    collect(immune, STEP_MS)
    expect(statusesOf(immune)).toEqual([])
    expect(immuneRoll.calls.count).toBe(2)
  })
})
