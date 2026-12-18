import { describe, expect, it } from 'vitest'
import { STEP_MS, type Game } from './game'
import { parseMap } from './map'
import { skills as realSkills } from '../data/skills'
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

const shot = (id: number, hit: boolean, damage: number, skillId?: string) => ({ type: 'attack', ...(skillId ? { skillId } : {}), attacker: { kind: 'player' }, target: { kind: 'monster', id }, hit, damage, ranged: true })
const spent = (remaining: number, itemId = 'arrow', name = '箭', rarity = 'common') => ({ type: 'ammo-spent', itemId, name, rarity, enhancement: 0, remaining })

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
  it('射程用切比雪夫距離：斜向 6 格當場射得到；第 7 格射不到，要先走近一格才出手', () => {
    const map = parseMap(Array.from({ length: 8 }, () => '........'), { x: 0, y: 0 }, spawns([6, 6], [7, 0]))
    const near = archer(map)
    near.dispatch({ type: 'attack', monsterId: 1 })
    expect(near.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    expect(near.drainEvents().map(event => event.type)).toEqual(['skill-used', 'attack', 'ammo-spent'])

    const far = archer(map)
    far.dispatch({ type: 'attack', monsterId: 2 })
    expect(far.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    expect(far.drainEvents()).toEqual([])
    const { events, player } = untilAttack(far)

    expect(events[0]).toEqual({ type: 'skill-used', skillId: 'shoot', name: '精射' })
    expect(player).toMatchObject({ x: 1, y: 0 })
  })

  it('射中：傷害乘倍數、扣 MP 與一支箭、事件帶遠程標記', () => {
    const game = archer(parseMap(['..~~..'], { x: 0, y: 0 }, spawns([5, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'shoot', name: '精射' }, shot(1, true, 20, 'shoot'), spent(9)])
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

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'volley', name: '連射' }, shot(1, false, 0, 'volley'), spent(7)])
  })

  it('彈藥不足事件：剩餘數量剛降到門檻（20）以下那一次才發，之後每次扣箭不重複發', () => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])), arrows(21))
    game.dispatch({ type: 'attack', monsterId: 1 })

    const events = collect(game, 3100).filter(event => event.type === 'ammo-spent' || event.type === 'ammo-low')

    expect(events).toEqual([spent(20), spent(19), { type: 'ammo-low', itemId: 'arrow', name: '箭', rarity: 'common', enhancement: 0, remaining: 19 }, spent(18), spent(17)])
  })

  it('重擊類技能依手上武器選遠程那一組，持弓時要箭、射程用弓的；持劍打不到遠處', () => {
    const map = parseMap(['.......'], { x: 0, y: 0 }, spawns([5, 0]))
    const bow = archer(map)
    bow.dispatch({ type: 'attack', monsterId: 1 })
    expect(bow.dispatch({ type: 'use-hotbar', slot: 2 })).toEqual({ ok: true })
    expect(bow.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'smash', name: '重擊' }, shot(1, true, 26, 'smash'), spent(9)])

    const sword = createGameWithInventory(map, { gold: 0, pack: [], ...wearing({ weapon: 'sword' }) }, { monsterKinds: { dummy } })
    sword.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'smash' } })
    sword.dispatch({ type: 'attack', monsterId: 1 })
    expect(sword.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    const { events, player } = untilAttack(sword)
    expect(events[0]).toEqual({ type: 'skill-used', skillId: 'smash', name: '重擊' })
    expect(player).toMatchObject({ x: 4, y: 0 })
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

describe('技能超出射程：走到射程內有視線的第一格再施放', () => {
  const lane = () => archer(parseMap(['.............'], { x: 0, y: 0 }, spawns([12, 0])))

  it('接受指令但還不出手：資源與冷卻不動，走到射程（6）內的第一格才施放並一次扣清', () => {
    const game = lane()
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    expect(game.snapshot().character).toMatchObject({ mp: 34 })
    expect(game.snapshot().inventory.ammo).toMatchObject({ quantity: 10 })
    expect(game.snapshot().skills.find(skill => skill.id === 'shoot')).toMatchObject({ cooldownRemainingMs: 0 })
    const { events, player } = untilAttack(game)

    expect(events).toEqual([{ type: 'skill-used', skillId: 'shoot', name: '精射' }, shot(1, true, 20, 'shoot'), spent(9)])
    expect(player).toMatchObject({ x: 6, y: 0 })
    expect(game.snapshot().character).toMatchObject({ mp: 29 })
  })

  it('連按同一個技能不會讓角色原地打轉：照樣走到射程內才施放', () => {
    const game = lane()
    game.dispatch({ type: 'attack', monsterId: 1 })
    const events: unknown[] = []
    for (let elapsed = 0; elapsed < 10_000 && !events.some(event => (event as { type: string }).type === 'skill-used'); elapsed += STEP_MS) {
      game.dispatch({ type: 'use-hotbar', slot: 0 })
      game.advance(STEP_MS)
      events.push(...game.drainEvents())
    }

    expect(events.some(event => (event as { type: string }).type === 'skill-used')).toBe(true)
    expect(game.snapshot().player.x).toBeGreaterThan(5)
    expect(collect(game, 3000).some(event => event.type === 'attack-stopped')).toBe(false)
  })

  it('走不到能出手的位置（隔著寬水面、射程不夠）：指令被拒 out-of-range，什麼都不動', () => {
    const game = archer(parseMap(['..' + '~'.repeat(11) + '...'], { x: 0, y: 0 }, spawns([14, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'out-of-range' })

    expect(game.snapshot().character).toMatchObject({ mp: 34 })
    expect(game.snapshot().inventory.ammo).toMatchObject({ quantity: 10 })
    expect(collect(game, 500).some(event => event.type === 'skill-used')).toBe(false)
  })

  it('沒有選目標還是 no-target-in-range，不會自己走', () => {
    const game = lane()

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-target-in-range' })
  })

  it('走到時施放條件已不成立（途中卸下了弓）：中斷並說明原因，不扣 MP 與箭', () => {
    const game = lane()
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.dispatch({ type: 'unequip', slot: 'weapon' })

    const events = collect(game, 5000)

    expect(events).toContainEqual({ type: 'attack-stopped', reason: 'weapon-mismatch' })
    expect(events.some(event => event.type === 'skill-used')).toBe(false)
    expect(game.snapshot().character).toMatchObject({ mp: 34 })
  })

  it('途中改下別的指令（移動）就取消，不會到了再偷偷施放', () => {
    const game = lane()
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })

    expect(collect(game, 5000).some(event => event.type === 'skill-used')).toBe(false)
  })
})

describe('多重射擊：連射多支箭', () => {
  const real = { ...testSkills, multishot: realSkills.multishot! }
  const volleyer = (random: readonly number[], ammo = arrows(10), kind = dummy) => {
    const game = archer(parseMap(['.....'], { x: 0, y: 0 }, spawns([3, 0])), ammo, { skills: real, learned: ['shoot', 'volley', 'multishot'], random: scriptedRandom(...random), monsterKinds: { dummy: kind } })
    game.dispatch({ type: 'set-hotbar', slot: 3, entry: { kind: 'skill', skillId: 'multishot' } })
    game.dispatch({ type: 'attack', monsterId: 1 })
    return game
  }

  it('三支箭各自判命中與傷害（亂數依序：命中、浮動，一支一組），耗箭等於支數，只發一次耗箭事件', () => {
    const game = volleyer([0.5, 0.5, 0.99, 0.5, 0.5, 0.5])

    expect(game.dispatch({ type: 'use-hotbar', slot: 3 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'multishot', name: '多重射擊' }, shot(1, true, 10, 'multishot'), shot(1, false, 0, 'multishot'), shot(1, true, 10, 'multishot'), spent(7)])
    expect(game.snapshot().character).toMatchObject({ mp: 22 })
  })

  it('中途打倒目標：剩下的箭不射，但這一輪連射的箭照扣', () => {
    const game = volleyer([0.5], arrows(10), monsterKind({ maxHp: 15, attackIntervalMs: 60_000 }))

    game.dispatch({ type: 'use-hotbar', slot: 3 })

    const events = game.drainEvents()
    expect(events.filter(event => event.type === 'attack')).toEqual([shot(1, true, 10, 'multishot'), shot(1, true, 10, 'multishot')])
    expect(events.filter(event => event.type === 'ammo-spent')).toEqual([spent(7)])
  })

  it('箭不夠三支被拒，MP 與箭都不動', () => {
    const game = volleyer([0.5], arrows(2))

    expect(game.dispatch({ type: 'use-hotbar', slot: 3 })).toEqual({ ok: false, reason: 'no-ammo' })

    expect(game.snapshot().inventory.ammo).toMatchObject({ quantity: 2 })
    expect(game.snapshot().character).toMatchObject({ mp: 34 })
  })
})
