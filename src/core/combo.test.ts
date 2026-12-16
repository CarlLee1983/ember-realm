import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap } from './map'
import { createComboGame } from './test-combo'
import { cast } from './test-companions'
import { bossKind, collect, monsterKind, scriptedRandom, type TestGameOptions } from './test-support'
import type { Random } from './random'

/** 打不死、幾乎不出手的木樁（防禦 2）；免疫烙痕的木樁用來單獨量連擊的傷害。 */
const dummy = monsterKind({ maxHp: 9000, attackIntervalMs: 600_000 })
const resistant = monsterKind({ maxHp: 9000, attackIntervalMs: 600_000, statusImmune: ['brand'] })
const row = '.'.repeat(10)

/** 玩家在 (0,0) 手持迴旋刃（武器攻擊 4，近戰傷害 19，打木樁每擊 17），怪物依序站在 at 給的格子上，已鎖定第一隻。 */
function arena(kind: MonsterKind, at: readonly (readonly [number, number])[] = [[1, 0]], options: TestGameOptions = {}, worn: string | null = 'whirl', rows: readonly string[] = [row, row]): Game {
  const spawns = at.map(([x, y]) => ({ kind: 'dummy', at: { x, y } }))
  const game = createComboGame(parseMap(rows, { x: 0, y: 0 }, spawns), { monsterKinds: { dummy: kind }, random: scriptedRandom(0.5), ...options }, worn)
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.drainEvents()
  return game
}

const comboOf = (game: Game) => game.snapshot().statuses.find(status => status.kind === 'combo')
const brandOf = (game: Game, index = 0) => game.snapshot().monsters[index]?.statuses.find(status => status.kind === 'brand')
const mpOf = (game: Game) => game.snapshot().character?.mp
const playerDamages = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'attack' && event.attacker.kind === 'player' ? [event.damage] : []))

/** 施放一個技能並回傳這一下打出的傷害。 */
function strike(game: Game, skillId: string, slot = 0): readonly number[] {
  game.drainEvents()
  expect(cast(game, skillId, slot)).toEqual({ ok: true })
  return playerDamages(game.drainEvents())
}

/** 把亂數包起來數一共取了幾次。 */
function counting(inner: Random): { readonly random: Random; readonly calls: () => number } {
  let calls = 0
  return { random: () => { calls += 1; return inner() }, calls: () => calls }
}

describe('連擊層數', () => {
  it('連擊技每次施放加一層並刷新窗口（4 秒），窗口內沒再出手就歸零並發出結束事件', () => {
    const game = arena(resistant)

    cast(game, 'jab')
    expect(comboOf(game)).toEqual({ kind: 'combo', strength: 0, stacks: 1, remainingMs: 4000 })
    game.advance(3000)
    expect(comboOf(game)?.remainingMs).toBe(1000)
    game.drainEvents()

    cast(game, 'jab')
    expect(comboOf(game)).toEqual({ kind: 'combo', strength: 0, stacks: 2, remainingMs: 4000 })
    expect(game.drainEvents().filter(event => event.type === 'status-applied')).toEqual([{ type: 'status-applied', target: { kind: 'player' }, status: 'combo', durationMs: 4000 }])

    const later = collect(game, 4000)

    expect(comboOf(game)).toBeUndefined()
    expect(later).toContainEqual({ type: 'status-ended', target: { kind: 'player' }, status: 'combo' })
  })

  it('層數上限 5：第 6 次施放不再加層，窗口照樣刷新', () => {
    const game = arena(resistant)
    for (let index = 0; index < 5; index += 1) cast(game, 'jab')
    game.advance(1000)

    cast(game, 'jab')

    expect(comboOf(game)).toEqual({ kind: 'combo', strength: 0, stacks: 5, remainingMs: 4000 })
  })

  it('連綿（被動）讓窗口多 2 秒、層數上限多 1', () => {
    const game = arena(resistant, [[1, 0]], { learned: ['flow'] })
    for (let index = 0; index < 7; index += 1) cast(game, 'jab')

    expect(comboOf(game)).toEqual({ kind: 'combo', strength: 0, stacks: 6, remainingMs: 6000 })
  })

  it('每層連擊讓攻速 +3，與狂熱（+20）、舞燼形態（+25）走同一條速度通道相加', () => {
    const game = arena(resistant)
    expect(game.snapshot().character?.derived.attackSpeed).toBe(100)

    cast(game, 'jab')
    cast(game, 'jab')
    expect(game.snapshot().character?.derived.attackSpeed).toBe(106)
    cast(game, 'frenzy', 1)
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 126, dodge: 20 })
    cast(game, 'awaken', 2)

    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 151, moveSpeed: 115 })
  })

  it('連擊技的傷害每層 +6%：0 到 5 層依序是 17、18、19、20、21、22；終曲這類沒有連擊加成的技能不吃', () => {
    const game = arena(resistant)

    const damages = [0, 1, 2, 3, 4, 5].map(() => strike(game, 'jab')[0])

    expect(damages).toEqual([17, 18, 19, 20, 21, 22])
  })

  it('連擊技不取額外的亂數：每一擊只取命中與傷害浮動兩個', () => {
    const { random, calls } = counting(scriptedRandom(0.5))
    const game = arena(dummy, [[1, 0]], { random })
    const before = calls()

    cast(game, 'jab')
    expect(calls() - before).toBe(2)
    cast(game, 'triple', 1)

    expect(calls() - before).toBe(2 + 6)
  })
})

describe('烙痕與多段攻擊', () => {
  it('三連：依序三擊，每一擊各自判命中與傷害（亂數依序命中、傷害浮動）、各加一層烙痕並讓後面的擊受傷增加 5%，整次施放加三層連擊', () => {
    const game = arena(dummy, [[1, 0]], { random: scriptedRandom(0.5, 0, 0.5, 0.5, 0.5, 0.99) })
    game.drainEvents()

    expect(cast(game, 'triple')).toEqual({ ok: true })

    expect(playerDamages(game.drainEvents())).toEqual([11, 13, 14])
    expect(brandOf(game)).toEqual({ kind: 'brand', strength: 15, stacks: 3, remainingMs: 8000 })
    expect(comboOf(game)).toMatchObject({ stacks: 3, remainingMs: 4000 })
    expect(mpOf(game)).toBe(33)
  })

  it('命中才加烙痕：落空的一擊不加，連擊層數仍算（成功出手）', () => {
    const game = arena(dummy, [[1, 0]], { random: scriptedRandom(0.99, 0.5) })

    cast(game, 'jab')

    expect(brandOf(game)).toBeUndefined()
    expect(comboOf(game)).toMatchObject({ stacks: 1 })
  })

  it('烙痕上限 5 層，超過不再加；持續 8 秒，到期發出結束事件', () => {
    const game = arena(dummy)
    for (let index = 0; index < 7; index += 1) cast(game, 'jab')

    expect(brandOf(game)).toMatchObject({ stacks: 5, strength: 25, remainingMs: 8000 })
    game.drainEvents()
    const later = collect(game, 8000)

    expect(brandOf(game)).toBeUndefined()
    expect(later).toContainEqual({ type: 'status-ended', target: { kind: 'monster', id: 1 }, status: 'brand' })
  })

  it('旋斬：整次施放只加一層連擊，圈內每隻命中的怪各加一層烙痕', () => {
    const game = arena(dummy, [[1, 0], [0, 1], [1, 1], [5, 0]])

    expect(strike(game, 'spin')).toEqual([14, 14, 14])

    expect(comboOf(game)).toMatchObject({ stacks: 1 })
    expect([0, 1, 2, 3].map(index => brandOf(game, index)?.stacks)).toEqual([1, 1, 1, undefined])
  })

  it('烙痕對首領也有效；怪物資料的免疫清單才擋得掉', () => {
    const boss = arena(bossKind({}, { attackIntervalMs: 600_000 }))
    const immune = arena(resistant)

    cast(boss, 'jab')
    cast(immune, 'jab')

    expect(brandOf(boss)).toMatchObject({ stacks: 1 })
    expect(brandOf(immune)).toBeUndefined()
  })

  it('怪物死亡烙痕隨之消失，重生的怪物是乾淨的', () => {
    const game = arena(monsterKind({ maxHp: 30, attackIntervalMs: 600_000 }))
    cast(game, 'jab')
    expect(brandOf(game)).toMatchObject({ stacks: 1 })

    cast(game, 'jab')
    expect(game.snapshot().monsters).toEqual([])
    collect(game, 11_000)

    expect(game.snapshot().monsters.map(monster => monster.statuses)).toEqual([[]])
  })

  it('破綻：兩層烙痕加減防 20%（六秒），減防讓之後的傷害變高', () => {
    const game = arena(monsterKind({ maxHp: 9000, attackIntervalMs: 600_000, defense: 10 }))

    expect(strike(game, 'flaw')).toEqual([5])

    expect(game.snapshot().monsters[0]?.statuses).toEqual([{ kind: 'brand', strength: 10, stacks: 2, remainingMs: 8000 }, { kind: 'defense-down', strength: 20, stacks: 1, remainingMs: 6000 }])
    expect(comboOf(game)).toMatchObject({ stacks: 1 })
    expect(strike(game, 'jab', 1)).toEqual([13])
  })
})

describe('終曲（引爆）', () => {
  it('層數不足三層被拒（combo-insufficient），不扣 MP、不進冷卻', () => {
    const game = arena(dummy)
    cast(game, 'jab')
    cast(game, 'jab')

    expect(cast(game, 'finale', 1)).toEqual({ ok: false, reason: 'combo-insufficient' })

    expect(mpOf(game)).toBe(32)
    expect(comboOf(game)).toMatchObject({ stacks: 2 })
  })

  it('沒有手持迴旋刃被拒（weapon-mismatch），不扣 MP', () => {
    const game = arena(dummy, [[1, 0]], {}, null)
    for (let index = 0; index < 3; index += 1) cast(game, 'jab')

    expect(cast(game, 'finale', 1)).toEqual({ ok: false, reason: 'weapon-mismatch' })

    expect(mpOf(game)).toBe(31)
  })

  it('消耗目標全部烙痕：傷害是基礎倍率 1.5 加每層 0.4，引爆後烙痕歸零、連擊層數不變也不增加', () => {
    const game = arena(dummy)
    for (let index = 0; index < 3; index += 1) cast(game, 'jab')
    expect(brandOf(game)).toMatchObject({ stacks: 3 })
    game.drainEvents()

    expect(cast(game, 'finale', 1)).toEqual({ ok: true })

    const events = game.drainEvents()
    expect(playerDamages(events)).toEqual([46])
    expect(events).toContainEqual({ type: 'status-ended', target: { kind: 'monster', id: 1 }, status: 'brand' })
    expect(game.snapshot().monsters[0]?.statuses).toEqual([])
    expect(comboOf(game)).toMatchObject({ stacks: 3 })
  })

  it('目標身上沒有烙痕也能引爆，只有基礎倍率', () => {
    const game = arena(resistant)
    for (let index = 0; index < 3; index += 1) cast(game, 'jab')

    expect(strike(game, 'finale', 1)).toEqual([26])
  })

  it('舞燼形態中傷害乘 1.3（條件加成讀「目前在覺醒形態」），形態讓攻擊力提高之外不另算', () => {
    const plain = arena(dummy, [[1, 0]], { forms: { dancer: { name: '舞燼', art: 'ash-wolf', modifiers: {}, weaponClasses: ['melee'], skillRule: { kind: 'keep' } } } })
    for (let index = 0; index < 3; index += 1) cast(plain, 'jab')
    const awakened = arena(dummy, [[1, 0]], { forms: { dancer: { name: '舞燼', art: 'ash-wolf', modifiers: {}, weaponClasses: ['melee'], skillRule: { kind: 'keep' } } } })
    cast(awakened, 'awaken')
    for (let index = 0; index < 3; index += 1) cast(awakened, 'jab', 1)

    expect(strike(plain, 'finale', 3)).toEqual([46])
    expect(strike(awakened, 'finale', 3)).toEqual([60])
  })
})

describe('步影（位移）', () => {
  it('衝到目標相鄰格，算一層連擊並耗 MP', () => {
    const game = arena(dummy, [[6, 0]])

    expect(cast(game, 'lunge')).toEqual({ ok: true })

    expect(game.snapshot().player).toMatchObject({ x: 5, y: 0 })
    expect(game.drainEvents()).toContainEqual({ type: 'dashed', from: { x: 0, y: 0 }, to: { x: 5, y: 0 } })
    expect(comboOf(game)).toMatchObject({ stacks: 1 })
    expect(mpOf(game)).toBe(33)
  })

  it('被牆擋住一步都動不了就不發動、不扣 MP、不算連擊', () => {
    const game = arena(dummy, [[6, 0]], {}, 'whirl', ['.#........'])

    expect(cast(game, 'lunge')).toEqual({ ok: false, reason: 'dash-blocked' })

    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0 })
    expect(mpOf(game)).toBe(34)
    expect(comboOf(game)).toBeUndefined()
  })

  it('被占住的格子擋在第一步也一樣：別的怪物站在路上', () => {
    const game = arena(dummy, [[6, 0], [1, 0]], {}, 'whirl', [row])
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(cast(game, 'lunge')).toEqual({ ok: false, reason: 'dash-blocked' })
    expect(mpOf(game)).toBe(34)
  })

  it('半路才被擋住仍然發動：停在牆前一格', () => {
    const game = arena(dummy, [[6, 0]], {}, 'whirl', ['..#.......'])

    expect(cast(game, 'lunge')).toEqual({ ok: true })

    expect(game.snapshot().player).toMatchObject({ x: 1, y: 0 })
    expect(comboOf(game)).toMatchObject({ stacks: 1 })
  })
})

describe('舞燼覺醒與迴旋刃', () => {
  it('進入形態後職業技能照常可用（保留），攻速與移動速度併入速度通道，連擊層數照加', () => {
    const game = arena(resistant)

    cast(game, 'awaken')
    expect(game.snapshot().form).toMatchObject({ id: 'dancer', remainingMs: 40_000, skillRule: 'keep' })
    expect(cast(game, 'jab', 1)).toEqual({ ok: true })

    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 128, moveSpeed: 115 })
  })

  it('迴旋刃的攻擊間隔（850 毫秒）比單手刃（1000 毫秒）短：十秒內多出手', () => {
    const swings = (worn: string) => playerDamages(collect(arena(resistant, [[1, 0]], {}, worn), 10_000)).length

    expect(swings('whirl')).toBe(12)
    expect(swings('sword')).toBe(10)
  })
})
