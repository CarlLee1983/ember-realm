import { describe, expect, it } from 'vitest'
import { STEP_MS, type Game } from './game'
import { parseMap } from './map'
import { createTestGame, testSkills, collect, createGameWithInventory, monsterKind, noGear, scriptedRandom, wearing, type TestGameOptions } from './test-support'

/** 打不死也不還手的靶：測試只看射程、視線與彈藥。 */
const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
const spawns = (...xs: readonly (readonly [number, number])[]) => xs.map(([x, y]) => ({ kind: 'dummy', at: { x, y } }))
const arrows = (quantity: number, itemId = 'arrow') => ({ itemId, quantity })

/** 持弓、彈藥欄是給定的一疊箭；快捷欄第 1、2、3 格是精射、連射、重擊。亂數固定（命中、傷害浮動 0）。 */
function archer(map: ReturnType<typeof parseMap>, ammo: ReturnType<typeof arrows> | null = arrows(10), options: TestGameOptions = {}): Game {
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...wearing({ weapon: 'bow' }, ammo) }, { monsterKinds: { dummy }, random: scriptedRandom(0.5, 0.5), learned: ['shoot', 'volley'], ...options })
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'shoot' } })
  game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'skill', skillId: 'volley' } })
  game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'skill', skillId: 'smash' } })
  return game
}

/** 推進到第一個 attack 事件為止，回傳那一步的事件與玩家位置。 */
function untilAttack(game: Game) {
  for (let elapsed = 0; elapsed < 30_000; elapsed += STEP_MS) {
    game.advance(STEP_MS)
    const events = game.drainEvents()
    if (events.some(event => event.type === 'attack')) return { events, player: game.snapshot().player }
  }
  throw new Error('沒有等到出手')
}

const shot = (id: number, hit: boolean, damage: number) => ({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id }, hit, damage, ranged: true })
const spent = (remaining: number, itemId = 'arrow', name = '箭', rarity = 'common') => ({ type: 'ammo-spent', itemId, name, rarity, remaining })

describe('弓的普通攻擊', () => {
  it('目標在射程內且看得到：原地出手，命中與未命中各扣一支箭', () => {
    const game = archer(parseMap(['..........'], { x: 0, y: 0 }, spawns([5, 0])), arrows(10), { random: scriptedRandom(0.5, 0.5, 0.99, 0.5) })
    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })

    const events = collect(game, 1100)

    expect(events).toEqual([shot(1, true, 13), spent(9), shot(1, false, 0), spent(8)])
    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0 })
    expect(game.snapshot().inventory.ammo).toMatchObject({ quantity: 8 })
  })

  it('目標在射程外：沿路走到射程內的第一格就出手，不必貼身', () => {
    const game = archer(parseMap(['.............'], { x: 0, y: 0 }, spawns([12, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    const { events, player } = untilAttack(game)

    expect(events[0]).toEqual(shot(1, true, 13))
    expect(player).toMatchObject({ x: 4, y: 0 })
  })

  it('牆擋住視線：繞到看得到目標的格子才出手', () => {
    const game = archer(parseMap(['.........', '....#....', '.........'], { x: 0, y: 1 }, spawns([8, 1])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    const { events, player } = untilAttack(game)

    expect(events[0]).toEqual(shot(1, true, 13))
    expect(player.y).not.toBe(1)
  })

  it('水面只擋走路不擋視線：隔著水面照樣原地射', () => {
    const game = archer(parseMap(['...~~~..'], { x: 0, y: 0 }, spawns([7, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    const { events, player } = untilAttack(game)

    expect(events[0]).toEqual(shot(1, true, 13))
    expect(player).toMatchObject({ x: 0, y: 0 })
  })

  it('目標相鄰時遠程照樣能射，沒有近距離懲罰', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([1, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(untilAttack(game).events).toEqual([shot(1, true, 13), spent(9)])
  })

  it('走不到能出手的位置（隔著寬水面、射程不夠）：中斷追擊並說明原因', () => {
    const game = archer(parseMap(['..' + '~'.repeat(11) + '...'], { x: 0, y: 0 }, spawns([14, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    const events = collect(game, 2000)

    expect(events).toEqual([{ type: 'attack-stopped', reason: 'out-of-range' }])
    expect(game.snapshot().player.target).toBeNull()
  })

  it('弓的射程用的是遠程那一組數值：遠程傷害 15 扣防禦 2', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(untilAttack(game).events[0]).toEqual(shot(1, true, 13))
  })

  it('箭的追加傷害併入遠程傷害', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])), arrows(10, 'fineArrow'))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(untilAttack(game).events).toEqual([shot(1, true, 15), spent(9, 'fineArrow', '精製箭', 'uncommon')])
  })

  it('沒有彈藥：攻擊指令被拒、不設目標', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])), null)

    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: false, reason: 'no-ammo' })

    expect(game.snapshot().player.target).toBeNull()
  })

  it('追擊中箭用光：最後一發之後中斷自動追擊並提示沒有彈藥', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])), arrows(1))
    game.dispatch({ type: 'attack', monsterId: 1 })

    const events = collect(game, 3000)

    expect(events).toEqual([shot(1, true, 13), spent(0), { type: 'attack-stopped', reason: 'no-ammo' }])
    expect(game.snapshot().player.target).toBeNull()
    expect(game.snapshot().inventory.ammo).toBeNull()
  })

  it('換成不吃箭的武器：箭留在彈藥欄、普攻不扣箭，也不打出遠程標記', () => {
    const game = createGameWithInventory(parseMap(['.....'], { x: 0, y: 0 }, spawns([1, 0])), { gold: 0, pack: [], ...wearing({ weapon: 'sword' }, arrows(10)) }, { monsterKinds: { dummy }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const events = untilAttack(game).events

    expect(events).toEqual([{ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 17 }])
    expect(game.snapshot().inventory.ammo).toMatchObject({ quantity: 10 })
  })
})

describe('技能的出手檢查', () => {
  it('射程用切比雪夫距離：斜向 6 格射得到、第 7 格射不到', () => {
    const map = parseMap(Array.from({ length: 8 }, () => '........'), { x: 0, y: 0 }, spawns([6, 6], [7, 0]))
    const game = archer(map)

    game.dispatch({ type: 'attack', monsterId: 2 })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-target-in-range' })
    game.dispatch({ type: 'attack', monsterId: 1 })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
  })

  it('射中：傷害乘倍數、扣 MP 與一支箭、事件帶遠程標記', () => {
    const game = archer(parseMap(['..~~..'], { x: 0, y: 0 }, spawns([5, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'shoot', name: '精射' }, shot(1, true, 20), spent(9)])
    expect(game.snapshot().character).toMatchObject({ mp: 29 })
  })

  it('牆擋視線被拒：MP、箭、冷卻都不動', () => {
    const game = archer(parseMap(['..#.....'], { x: 0, y: 0 }, spawns([6, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-line-of-sight' })

    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().character).toMatchObject({ mp: 34 })
    expect(game.snapshot().inventory.ammo).toMatchObject({ quantity: 10 })
    expect(game.snapshot().skills.find(skill => skill.id === 'shoot')).toMatchObject({ cooldownRemainingMs: 0 })
  })

  it('武器類型不符被拒：空手與持劍都不能用要求弓的技能', () => {
    const map = parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0]))
    for (const worn of [noGear, wearing({ weapon: 'sword' }, arrows(10))]) {
      const game = createGameWithInventory(map, { gold: 0, pack: [], ...worn }, { monsterKinds: { dummy }, learned: ['shoot'] })
      game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'shoot' } })
      game.dispatch({ type: 'attack', monsterId: 1 })

      expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'weapon-mismatch' })
      expect(game.snapshot().character).toMatchObject({ mp: 34 })
    }
  })

  it('沒有彈藥或不夠扣：被拒，MP 與箭都不動；剛好夠就能射', () => {
    const map = parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0]))
    const bare = archer(map, null)
    bare.dispatch({ type: 'attack', monsterId: 1 })
    expect(bare.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-ammo' })

    const two = archer(map, arrows(2))
    two.dispatch({ type: 'attack', monsterId: 1 })
    expect(two.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: false, reason: 'no-ammo' })
    expect(two.snapshot().inventory.ammo).toMatchObject({ quantity: 2 })
    expect(two.snapshot().character).toMatchObject({ mp: 34 })

    const three = archer(map, arrows(3))
    three.dispatch({ type: 'attack', monsterId: 1 })
    expect(three.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: true })
    expect(three.snapshot().inventory.ammo).toBeNull()
  })

  it('依 ammoCost 扣箭，未命中也照扣', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])), arrows(10), { random: scriptedRandom(0.99, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.dispatch({ type: 'use-hotbar', slot: 1 })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'volley', name: '連射' }, shot(1, false, 0), spent(7)])
  })

  it('彈藥不足事件：剩餘數量剛降到門檻（20）以下那一次才發，之後每次扣箭不重複發', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])), arrows(21))
    game.dispatch({ type: 'attack', monsterId: 1 })

    const events = collect(game, 3100).filter(event => event.type === 'ammo-spent' || event.type === 'ammo-low')

    expect(events).toEqual([spent(20), spent(19), { type: 'ammo-low', itemId: 'arrow', name: '箭', rarity: 'common', remaining: 19 }, spent(18), spent(17)])
  })

  it('重擊類技能依手上武器選遠程那一組，持弓時要箭、射程用弓的；持劍打不到遠處', () => {
    const map = parseMap(['.......'], { x: 0, y: 0 }, spawns([5, 0]))
    const bow = archer(map)
    bow.dispatch({ type: 'attack', monsterId: 1 })
    expect(bow.dispatch({ type: 'use-hotbar', slot: 2 })).toEqual({ ok: true })
    expect(bow.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'smash', name: '重擊' }, shot(1, true, 26), spent(9)])

    const sword = createGameWithInventory(map, { gold: 0, pack: [], ...wearing({ weapon: 'sword' }) }, { monsterKinds: { dummy } })
    sword.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'smash' } })
    sword.dispatch({ type: 'attack', monsterId: 1 })
    expect(sword.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-target-in-range' })
  })
})

describe('技能的出手資料檢查', () => {
  const map = parseMap(['.....'], { x: 0, y: 0 })
  const withSkill = (skill: (typeof testSkills)[string]) => () => createTestGame(map, { skills: { ...testSkills, broken: skill } })
  const effect = { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } as const
  const base = { name: '壞技能', description: '', mpCost: 1, cooldownMs: 0, effect }

  it('要求不存在的武器類型、不合理的射程、彈藥與範圍數字都在開局被擋下', () => {
    expect(withSkill({ ...base, requiresWeapon: ['harp'] })).toThrow('技能要求了未知的武器類型：broken → harp')
    expect(withSkill({ ...base, range: 0 })).toThrow('技能的射程要是正整數：broken')
    expect(withSkill({ ...base, ammoCost: 1.5 })).toThrow('技能的彈藥消耗要是正整數：broken')
    expect(withSkill({ ...base, shape: { kind: 'self-circle', radius: 2, maxTargets: 0 } })).toThrow('技能的單次最大目標數要是正整數：broken')
    expect(withSkill({ ...base, shape: { kind: 'line', length: 5, width: 0, maxTargets: 3 } })).toThrow('直線技能的長度要是正整數、寬度要大於 0：broken')
    expect(withSkill({ ...base, shape: { kind: 'target-circle', radius: 0, maxTargets: 3 } })).toThrow('圓形技能的半徑要是正整數：broken')
  })

  it('正常的技能資料可以開局', () => {
    expect(withSkill({ ...base, requiresWeapon: ['bow'], range: 6, ammoCost: 2, shape: { kind: 'line', length: 5, width: 1, maxTargets: 3 } })).not.toThrow()
  })
})
