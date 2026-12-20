import { describe, expect, it } from 'vitest'
import type { MonsterKind, MonsterSpell } from '../data/monsters'
import type { SkillDef, TargetShape } from '../data/skills'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap } from './map'
import { cast, createCompanionGame } from './test-companions'
import { collect, collectUntil, createGameWithInventory, monsterKind, noGear, statusSkillIds, wearing } from './test-support'

const isCast = (event: GameEvent) => event.type === 'monster-spell'
const isStarted = (event: GameEvent) => event.type === 'monster-spell-started'
const isMonsterAttack = (event: GameEvent) => event.type === 'attack' && event.attacker.kind === 'monster'

/** 亂數固定在 value，要換值就改它；怪物範圍施法的測試靠它在前搖期間把命中骰成 miss。 */
const dice = { value: 0.5 }
const roll = () => dice.value

const circle = (radius: number): TargetShape => ({ kind: 'self-circle', radius, maxTargets: 3 })
const base = { description: '怪物的技能', mpCost: 0, cooldownMs: 0 }
/** 物理範圍技能（不是法術）：傷害 1.5 倍；怪物攻擊 26、玩家防禦 6 時是 20 × 1.5 = 30。 */
const stomp = (extra: Partial<SkillDef> = {}): SkillDef => ({ ...base, name: '踐踏', shape: circle(1), effect: { kind: 'strike', damageMultiplier: 1.5, hitBonus: 0 }, ...extra })
/** 魔法範圍技能（法術）：威力 30。 */
const burst = (extra: Partial<SkillDef> = {}): SkillDef => ({ ...base, name: '熔爆', shape: circle(1), spell: true, effect: { kind: 'magic-damage', power: 30 }, ...extra })
const sure = (skill: SkillDef): MonsterSpell => ({ skill, chance: 1, cooldownMs: 60_000 })

/** 主動、攻擊 26、每秒出手的怪物，帶一個必放的法術；站著不動靠玩家貼身（相鄰時玩家第 1010 毫秒被盯上、同一步開始前搖）。 */
const caster = (spell: MonsterSpell): MonsterKind => monsterKind({ behaviour: 'aggressive', sightRange: 9, attack: 26, attackIntervalMs: 1000, maxHp: 500, leashRange: 50, spells: [spell] })

const rows = Array.from({ length: 5 }, () => '............')
/** 玩家 (2,2)、怪物 (3,2) 相鄰；第二隻（種類 dummy）可選。 */
const arena = (extra: readonly (readonly [number, number])[] = [], layout = {}) =>
  parseMap(rows, { x: 2, y: 2 }, [{ kind: 'wolf', at: { x: 3, y: 2 } }, ...extra.map(([x, y]) => ({ kind: 'dummy', at: { x, y } }))], layout)

function hero(map: ReturnType<typeof parseMap>, kind: MonsterKind, worn: Parameters<typeof wearing>[0] | null = null): Game {
  dice.value = 0.5
  const inventory = { gold: 0, pack: [], ...(worn ? wearing(worn) : noGear) }
  return createGameWithInventory(map, inventory, { monsterKinds: { wolf: kind, dummy: monsterKind({ behaviour: 'passive', maxHp: 500 }) }, random: roll, learned: statusSkillIds })
}

/** 玩家用技能（要先選中怪物 1）打在怪物身上。 */
function strikeWith(game: Game, skillId: string) {
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
  game.dispatch({ type: 'use-hotbar', slot: 0 })
  game.drainEvents()
}

const untilStarted = (game: Game) => collectUntil(game, found => found.some(isStarted))
const untilCast = (game: Game) => collectUntil(game, found => found.some(isCast))
const hpOf = (game: Game) => game.snapshot().character?.hp

describe('怪物的範圍技能與前搖', () => {
  const nine = [
    { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 },
    { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 },
    { x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 },
  ]

  it('前搖開始發「怪物開始施法」（形狀、中心與受影響的格子），前搖 1500 毫秒後才結算：單一「怪物施法」事件帶命中的目標與傷害', () => {
    const game = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))

    const started = untilStarted(game)

    expect(started.find(isStarted)).toEqual({ type: 'monster-spell-started', monsterId: 1, name: '踐踏', castMs: 1500, shape: circle(1), center: { x: 3, y: 2 }, tiles: nine })
    expect(game.snapshot().timeMs).toBe(1010)
    expect(hpOf(game)).toBe(110)
    expect(game.snapshot().monsters[0]?.casting).toEqual({ name: '踐踏', castMs: 1500, remainingMs: 1500, tiles: nine })

    const resolved = untilCast(game)

    expect(game.snapshot().timeMs).toBe(2510)
    expect(resolved.filter(event => event.type !== 'save-due')).toEqual([
      { type: 'monster-spell', monsterId: 1, name: '踐踏', center: { x: 3, y: 2 }, targets: [{ target: { kind: 'player' }, damage: 30 }] },
      { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 30 },
    ])
    expect(hpOf(game)).toBe(80)
    expect(game.snapshot().monsters[0]?.casting).toBeNull()
  })

  it('快照的前搖資料每一層都凍結，不引用核心內部狀態', () => {
    const game = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))
    untilStarted(game)

    const casting = game.snapshot().monsters[0]?.casting

    expect([casting, casting?.tiles, casting?.tiles[0]].map(value => Object.isFrozen(value))).toEqual([true, true, true])
    expect(game.snapshot().monsters[0]?.casting?.tiles).toEqual(nine)
  })

  it('前搖期間怪物原地不動、鎖定不變（仍追擊玩家）', () => {
    const game = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))
    untilStarted(game)

    collect(game, 1000)

    expect(game.snapshot().monsters[0]).toMatchObject({ x: 3, y: 2, mode: 'aggro' })
    expect(game.snapshot().monsters[0]?.casting?.remainingMs).toBe(500)
  })

  it('前搖中走出範圍就躲掉：結算時依當時位置重選目標，沒有人被打到', () => {
    const game = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))
    untilStarted(game)
    game.dispatch({ type: 'move', to: { x: 9, y: 2 } })

    const resolved = untilCast(game)

    expect(resolved.find(isCast)).toEqual({ type: 'monster-spell', monsterId: 1, name: '踐踏', center: { x: 3, y: 2 }, targets: [] })
    expect(resolved.some(isMonsterAttack)).toBe(false)
    expect(hpOf(game)).toBe(110)
  })

  it('沒有 castMs 的技能沒有前搖：出手時間一到立刻結算，不發「開始施法」', () => {
    const game = hero(arena(), caster(sure(stomp())))

    const events = untilCast(game)

    expect(events.some(isStarted)).toBe(false)
    expect(game.snapshot().timeMs).toBe(1010)
    expect(events.find(isMonsterAttack)).toMatchObject({ hit: true, damage: 30 })
    expect(game.snapshot().monsters[0]?.casting).toBeNull()
  })

  it('前搖中被暈眩就取消，不再結算', () => {
    const game = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))
    untilStarted(game)
    strikeWith(game, 'stun')

    const events = collect(game, 2000)

    expect(events.some(isCast)).toBe(false)
    expect(events.some(isMonsterAttack)).toBe(false)
    expect(game.snapshot().monsters[0]?.casting).toBeNull()
    expect(hpOf(game)).toBe(110)
  })

  it('前搖中被沉默：法術取消，物理技能不受影響', () => {
    const spell = hero(arena(), caster(sure(burst({ castMs: 1500 }))))
    const physical = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))
    for (const game of [spell, physical]) {
      untilStarted(game)
      strikeWith(game, 'hush')
    }

    const cancelled = collect(spell, 2000)
    const resolved = collect(physical, 2000)

    expect(cancelled.some(isCast)).toBe(false)
    expect(spell.snapshot().monsters[0]?.casting).toBeNull()
    expect(resolved.find(isCast)).toMatchObject({ targets: [{ target: { kind: 'player' }, damage: 30 }] })
  })

  it('玩家進安全區：前搖取消、結算不計入玩家（怪物放棄追擊走回去）', () => {
    const map = parseMap(rows, { x: 4, y: 2 }, [{ kind: 'wolf', at: { x: 5, y: 2 } }], { safeZone: [{ x: 0, y: 0, width: 3, height: 5 }] })
    const game = hero(map, caster(sure(stomp({ castMs: 1500 }))))
    untilStarted(game)
    game.dispatch({ type: 'move', to: { x: 1, y: 2 } })

    const events = collect(game, 3000)

    expect(events.some(isCast)).toBe(false)
    expect(game.snapshot().monsters[0]?.casting).toBeNull()
    expect(hpOf(game)).toBe(110)
  })

  it('玩家一開始就在安全區：怪物不追、不施法', () => {
    const map = parseMap(rows, { x: 2, y: 2 }, [{ kind: 'wolf', at: { x: 3, y: 2 } }], { safeZone: [{ x: 0, y: 0, width: 3, height: 5 }] })
    const game = hero(map, caster(sure(stomp({ castMs: 1500 }))))

    const events = collect(game, 4000)

    expect(events.some(isStarted)).toBe(false)
    expect(events.some(isCast)).toBe(false)
  })

  it('不傷其他怪物：範圍裡的另一隻怪血量不變、也沒被激怒', () => {
    const game = hero(arena([[4, 2]]), caster(sure(stomp({ castMs: 1500 }))))

    untilCast(game)

    expect(game.snapshot().monsters[1]).toMatchObject({ kind: 'dummy', hp: 500, mode: 'idle', x: 4, y: 2 })
  })

  it('直線：從怪物朝玩家延伸，格子只列地圖內；玩家離開直線就躲掉', () => {
    const line: SkillDef = stomp({ castMs: 1500, range: 4, shape: { kind: 'line', length: 4, width: 1, maxTargets: 3 } })
    const hit = hero(arena(), caster(sure(line)))
    const dodged = hero(arena(), caster(sure(line)))

    const started = untilStarted(hit).find(isStarted)
    untilStarted(dodged)
    dodged.dispatch({ type: 'move', to: { x: 2, y: 0 } })

    expect(started).toMatchObject({ center: { x: 3, y: 2 }, tiles: [{ x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 }] })
    expect(untilCast(hit).find(isCast)).toMatchObject({ targets: [{ target: { kind: 'player' }, damage: 30 }] })
    expect(untilCast(dodged).find(isCast)).toMatchObject({ targets: [] })
  })

  it('以目標為中心的圓：中心是開始時玩家所在格，不是怪物', () => {
    const skill = stomp({ castMs: 1500, range: 3, shape: { kind: 'target-circle', radius: 1, maxTargets: 3 } })
    const game = hero(arena(), caster(sure(skill)))

    const started = untilStarted(game).find(isStarted)

    expect(started).toMatchObject({ center: { x: 2, y: 2 }, tiles: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 1, y: 3 }, { x: 2, y: 3 }, { x: 3, y: 3 }] })
  })

  it('範圍格子不含安全區', () => {
    const map = parseMap(rows, { x: 4, y: 2 }, [{ kind: 'wolf', at: { x: 5, y: 2 } }], { safeZone: [{ x: 0, y: 0, width: 5, height: 1 }] })
    const game = hero(map, caster(sure(stomp({ castMs: 1500, shape: circle(2) }))))

    const started = untilStarted(game).find(isStarted)

    expect(started).toMatchObject({ center: { x: 5, y: 2 } })
    expect(started?.type === 'monster-spell-started' ? started.tiles.some(tile => tile.y === 0 && tile.x <= 4) : null).toBe(false)
  })

  it('狀態技能：自身圓前搖後結算，玩家依魔法抗性判成功率並掛上狀態', () => {
    const stun: SkillDef = { ...base, name: '震懾', castMs: 1500, shape: circle(1), spell: true, effect: { kind: 'status', status: 'stun', target: 'enemy', durationMs: 2000, successPercent: 100 } }
    const game = hero(arena(), caster(sure(stun)))

    const events = untilCast(game)

    expect(events.find(isCast)).toMatchObject({ name: '震懾', targets: [{ target: { kind: 'player' }, damage: 0 }] })
    expect(game.snapshot().statuses).toEqual([{ kind: 'stun', strength: 0, stacks: 1, remainingMs: 2000 }])
  })
})

describe('怪物範圍技能的物理與魔法', () => {
  /** 開始前搖之後才把亂數換成 value（前搖期間不取亂數），再跑到結算。 */
  function resolveWith(game: Game, value: number): readonly GameEvent[] {
    untilStarted(game)
    dice.value = value
    return untilCast(game)
  }

  it('物理：走命中與迴避——亂數 0.999 打不中（miss 照發 attack，targets 空）；命中時吃防禦（防禦 9：（26−9）× 1.5 四捨五入 = 26）', () => {
    const missed = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))
    const worn = hero(arena(), caster(sure(stomp({ castMs: 1500 }))), { body: 'vest' })

    const miss = resolveWith(missed, 0.999)
    const hit = resolveWith(worn, 0.5)

    expect(miss.find(isMonsterAttack)).toEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: false, damage: 0 })
    expect(miss.find(isCast)).toMatchObject({ targets: [] })
    expect(hpOf(missed)).toBe(110)
    expect(hit.find(isMonsterAttack)).toMatchObject({ hit: true, damage: 26 })
    expect(hpOf(worn)).toBe(84)
  })

  it('魔法：不判迴避（0.999 照樣命中，變異 +10% 得 33）、不吃防禦（穿背心照樣 30）、吃魔法抗性（符文披風 8 減 24%：30 → 23）；事件帶 magic', () => {
    const unshielded = hero(arena(), caster(sure(burst({ castMs: 1500 }))))
    const armored = hero(arena(), caster(sure(burst({ castMs: 1500 }))), { body: 'vest' })
    const resistant = hero(arena(), caster(sure(burst({ castMs: 1500 }))), { cloak: 'runecloak' })

    const high = resolveWith(unshielded, 0.999)
    const plain = resolveWith(armored, 0.5)
    const resisted = resolveWith(resistant, 0.5)

    expect(high.find(isMonsterAttack)).toEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 33, magic: true })
    expect(plain.find(isMonsterAttack)).toMatchObject({ damage: 30, magic: true })
    expect(resisted.find(isMonsterAttack)).toMatchObject({ damage: 23 })
  })

  it('物理範圍技能不觸發反擊（反擊只對相鄰的近戰普通攻擊）', () => {
    const game = hero(arena(), caster(sure(stomp({ castMs: 1500 }))))
    game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'skill', skillId: 'riposte' } })
    game.dispatch({ type: 'use-hotbar', slot: 1 })
    game.drainEvents()

    const events = untilCast(game)

    expect(events.some(event => event.type === 'counter-struck')).toBe(false)
    expect(hpOf(game)).toBe(80)
  })
})

describe('直線魔法吐息', () => {
  const breath = caster({ ...sure(burst({ castMs: 1200, range: 4, shape: { kind: 'line', length: 4, width: 1, maxTargets: 4 } })), opening: true })

  it.each(['bind', 'hush'])('開場吐息受到 %s 就中斷，冷卻期間不會重放', skill => {
    const game = hero(arena(), breath)
    expect(untilStarted(game).find(isStarted)).toBeDefined()
    expect(game.snapshot().timeMs).toBe(10)
    strikeWith(game, skill)
    const events = collect(game, 4500)
    expect(events.some(isCast)).toBe(false)
    expect(events.some(isStarted)).toBe(false)
    expect(game.snapshot().monsters[0]?.casting).toBeNull()
  })

  it('隔牆索敵不能搶先施法', () => {
    const map = parseMap(['.....', '..#..'], { x: 3, y: 1 }, [{ kind: 'wolf', at: { x: 1, y: 1 } }])
    const game = hero(map, breath)
    expect(collect(game, 500).some(isStarted)).toBe(false)
    expect(game.snapshot().monsters[0]?.mode).toBe('aggro')
  })

  it('第一格就是安全區時不會空放，轉到有火道的一側仍能施法', () => {
    const map = parseMap(['.....', '.....'], { x: 3, y: 1 }, [{ kind: 'wolf', at: { x: 1, y: 1 } }],
      { safeZone: [{ x: 2, y: 1, width: 1, height: 1 }] })
    const game = hero(map, { ...breath, range: 3 })
    expect(collect(game, 500).some(isStarted)).toBe(false)
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
    expect(collect(game, 1600).find(isStarted)).toMatchObject({ tiles: [{ x: 1, y: 0 }] })
  })

  it('先束縛再脫離的怪物回家後不能補放開場吐息', () => {
    const game = hero(arena([], { safeZone: [{ x: 1, y: 2, width: 1, height: 1 }] }), breath)
    strikeWith(game, 'bind')
    game.dispatch({ type: 'move', to: { x: 1, y: 2 } })
    expect(collect(game, 6000).some(isStarted)).toBe(false)
    expect(game.snapshot().monsters[0]?.mode).toBe('idle')
    game.dispatch({ type: 'move', to: { x: 2, y: 2 } })
    expect(collect(game, 500).some(isStarted)).toBe(false)
    expect(collect(game, 1000).some(isStarted)).toBe(true)
  })

  it('開場時退到安全區再回來，準備好的吐息也要等普通出手間隔', () => {
    const map = arena([], { safeZone: [{ x: 1, y: 2, width: 1, height: 1 }] })
    const game = hero(map, { ...breath, spells: breath.spells!.map(spell => ({ ...spell, cooldownMs: 100 })) })
    expect(untilStarted(game).find(isStarted)).toBeDefined()
    game.dispatch({ type: 'move', to: { x: 1, y: 2 } })
    game.advance(500)
    expect(game.snapshot().monsters[0]?.mode).toBe('idle')
    game.dispatch({ type: 'move', to: { x: 2, y: 2 } })
    expect(collect(game, 500).some(isStarted)).toBe(false)
    expect(game.snapshot().monsters[0]?.mode).toBe('aggro')
    expect(collect(game, 1000).some(isStarted)).toBe(true)
  })

  it.each([
    ['牆壁', '...#.', []],
    ['安全區', '.....', [{ x: 3, y: 1, width: 1, height: 1 }]],
    ['邊界', '...', []],
  ] as const)('預警在%s之前停止，側移閃避後結算仍保留原來的格子', (_, row, safeZone) => {
    const map = parseMap(['.'.repeat(row.length), row], { x: 1, y: 1 }, [{ kind: 'wolf', at: { x: 0, y: 1 } }], { safeZone })
    const game = hero(map, breath)
    const tiles = [{ x: 1, y: 1 }, { x: 2, y: 1 }]
    expect(untilStarted(game).find(isStarted)).toMatchObject({ tiles })
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
    expect(untilCast(game).find(isCast)).toMatchObject({ tiles, targets: [] })
  })

  it('吐息命中記錄結算當下的格序，玩家走近時不沿用起手時的距離', () => {
    const map = parseMap(['.....'], { x: 2, y: 0 }, [{ kind: 'wolf', at: { x: 0, y: 0 } }])
    const game = hero(map, { ...breath, range: 2 })
    expect(untilStarted(game).find(isStarted)).toBeDefined()
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
    expect(untilCast(game).find(isMonsterAttack)).toMatchObject({ target: { kind: 'player' }, lineHit: { step: 1, length: 4 } })
  })

  it('玩家側移後只打到留在預警格內的同伴', () => {
    const map = parseMap(['#....', '.....', '#....'], { x: 0, y: 1 }, [{ kind: 'wolf', at: { x: 3, y: 1 } }])
    const game = createCompanionGame(map, { monsterKinds: { wolf: { ...breath, range: 3 } }, random: () => 0.5 })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
    const tiles = [2, 1, 0].map(x => ({ x, y: 1 }))
    expect(untilStarted(game).find(isStarted)).toMatchObject({ tiles })
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
    const resolved = untilCast(game)
    expect(resolved.find(isCast)).toMatchObject({ tiles, targets: [{ target: { kind: 'companion', id: 1 }, damage: 30 }] })
    expect(resolved.find(isMonsterAttack)).toMatchObject({ target: { kind: 'companion', id: 1 }, lineHit: { step: 2, length: 3 } })
  })

  it('玩家繞到同一條直線上的牆後也不受傷', () => {
    const map = parseMap(['.....', '..#..'], { x: 1, y: 1 }, [{ kind: 'wolf', at: { x: 0, y: 1 } }])
    const game = hero(map, breath)
    const tiles = [{ x: 1, y: 1 }]
    expect(untilStarted(game).find(isStarted)).toMatchObject({ tiles })
    game.dispatch({ type: 'move', to: { x: 3, y: 1 } })
    expect(untilCast(game).find(isCast)).toMatchObject({ tiles, targets: [] })
    expect(game.snapshot().player).toMatchObject({ x: 3, y: 1 })
  })
})
