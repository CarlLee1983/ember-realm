import { describe, expect, it } from 'vitest'
import type { MonsterKind, MonsterSpell, OrdinaryMonsterKind } from '../data/monsters'
import type { SkillDef } from '../data/skills'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap } from './map'
import { collect, collectUntil, createGameWithInventory, monsterKind, noGear, scriptedRandom, spellSkillIds, statusSkillIds, type TestGameOptions, wearing } from './test-support'

const isMonsterAttack = (event: GameEvent) => event.type === 'attack' && event.attacker.kind === 'monster'
const casts = (events: readonly GameEvent[]) => events.filter(event => event.type === 'monster-spell')

function hero(map: ReturnType<typeof parseMap>, kind: MonsterKind, options: TestGameOptions = {}, worn: Parameters<typeof wearing>[0] | null = null): Game {
  return createGameWithInventory(map, { gold: 0, pack: [], ...(worn ? wearing(worn) : noGear) }, { monsterKinds: { wolf: kind }, random: scriptedRandom(0.5), learned: [...spellSkillIds, ...statusSkillIds], ...options })
}

const lane = (at: number) => parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: at, y: 0 } }])

describe('怪物的遠程普通攻擊', () => {
  /** 射程 4、攻擊 26（打玩家 20 點）、每秒出手；主動怪，視野 9。 */
  const archer = monsterKind({ behaviour: 'aggressive', sightRange: 9, attack: 26, attackIntervalMs: 1000, maxHp: 500, range: 4, leashRange: 50 })

  it('追擊時走到射程邊緣就停下出手，不貼身；事件帶 ranged', () => {
    const game = hero(lane(8), archer)

    const events = collectUntil(game, found => found.some(isMonsterAttack))

    expect(events.find(isMonsterAttack)).toEqual({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 20, ranged: true })
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 4, y: 0, mode: 'aggro' })
  })

  it('停下之後繼續在原地射，不會再靠近', () => {
    const game = hero(lane(8), archer)
    collect(game, 4000)

    expect(game.snapshot().monsters[0]).toMatchObject({ x: 4, y: 0 })
    expect(game.snapshot().character?.hp).toBeLessThan(110)
  })

  it('玩家躲在牆後（視線被擋）：怪物繞到看得見的位置才出手，而不是隔著牆射', () => {
    const wall = parseMap(['...#........', '...#........', '............'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 6, y: 0 } }])
    const game = hero(wall, archer)

    const events = collectUntil(game, found => found.some(isMonsterAttack), 20_000)

    expect(events.some(isMonsterAttack)).toBe(true)
    expect(game.snapshot().monsters[0]?.y).toBeGreaterThan(0)
  })

  it('遠程的攻擊不觸發反擊（反擊只對近戰）', () => {
    const game = hero(lane(8), archer, { learned: ['riposte'] })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'riposte' } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.drainEvents()

    const events = collectUntil(game, found => found.some(isMonsterAttack))

    expect(events.some(event => event.type === 'counter-struck')).toBe(false)
    expect(game.snapshot().character?.hp).toBe(90)
  })
})

describe('怪物施法', () => {
  const fireball: SkillDef = { name: '熔火球', description: '怪物的法術', mpCost: 0, cooldownMs: 0, range: 6, spell: true, effect: { kind: 'magic-damage', power: 30 } }
  const stun: SkillDef = { name: '震懾', description: '怪物的法術', mpCost: 0, cooldownMs: 0, range: 6, spell: true, effect: { kind: 'status', status: 'stun', target: 'enemy', durationMs: 2000, successPercent: 100 } }
  const caster = (spell: MonsterSpell, extra: Partial<OrdinaryMonsterKind> = {}) =>
    monsterKind({ behaviour: 'aggressive', sightRange: 9, attack: 26, attackIntervalMs: 1000, maxHp: 500, leashRange: 50, spells: [spell], ...extra })
  const sure = (skill: SkillDef, cooldownMs = 5000): MonsterSpell => ({ skill, chance: 1, cooldownMs })
  const spellHit = (damage: number) => ({ type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage, magic: true })

  it('出手時間到、玩家在射程內且看得到：施放魔法傷害（威力 30，亂數 0.5 不浮動），玩家 HP 110 → 80', () => {
    const game = hero(lane(5), caster(sure(fireball)))

    const events = collectUntil(game, found => found.some(isMonsterAttack))

    expect(events.filter(event => event.type !== 'save-due')).toEqual([{ type: 'monster-spell', monsterId: 1, name: '熔火球', center: { x: 0, y: 0 }, targets: [{ target: { kind: 'player' }, damage: 30 }] }, spellHit(30)])
    expect(game.snapshot().character?.hp).toBe(80)
  })

  it('玩家的魔法抗性與百分比減傷都對怪物的法術有效：抗性 8 減 24%（30 → 23），鐵膚再減 22%（23 → 18）', () => {
    const game = hero(lane(5), caster(sure(fireball)), {}, { cloak: 'runecloak' })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'ironhide' } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.drainEvents()

    const events = collectUntil(game, found => found.some(isMonsterAttack))

    expect(events.find(isMonsterAttack)).toEqual(spellHit(18))
  })

  it('護盾吸收怪物的魔法傷害：30 點護盾吸收 30 點法術，HP 不變', () => {
    const game = hero(lane(5), caster(sure(fireball)))
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'aegis' } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.drainEvents()

    const events = collectUntil(game, found => found.some(isMonsterAttack))

    expect(events).toContainEqual({ type: 'shield-absorbed', amount: 30, remaining: 0 })
    expect(game.snapshot().character?.hp).toBe(110)
  })

  it('狀態法術：玩家依魔法抗性判成功率——抗性 8（成功率 76%）亂數 0.5 中招、0.9 擋下', () => {
    const struck = hero(lane(5), caster(sure(stun)), { random: scriptedRandom(0.5) }, { cloak: 'runecloak' })
    const resisted = hero(lane(5), caster(sure(stun)), { random: scriptedRandom(0.9) }, { cloak: 'runecloak' })

    expect(collectUntil(struck, found => found.some(event => event.type === 'monster-spell'))).toContainEqual({ type: 'monster-spell', monsterId: 1, name: '震懾', center: { x: 0, y: 0 }, targets: [{ target: { kind: 'player' }, damage: 0 }] })
    expect(struck.snapshot().statuses).toEqual([{ kind: 'stun', strength: 0, stacks: 1, remainingMs: 2000 }])
    collectUntil(resisted, found => found.some(event => event.type === 'monster-spell'))
    expect(resisted.snapshot().statuses).toEqual([])
  })

  it('施放有冷卻：5 秒冷卻內不再施法，期間改打普通攻擊；冷卻好了又施法', () => {
    const game = hero(lane(5), caster(sure(fireball)))

    const events = collect(game, 6500)

    expect(casts(events)).toHaveLength(2)
    expect(events.filter(isMonsterAttack).length).toBeGreaterThan(2)
  })

  it('機率沒中就不施法：機率 0.3、亂數 0.5，只靠普通攻擊', () => {
    const game = hero(lane(5), caster({ skill: fireball, chance: 0.3, cooldownMs: 0 }))

    expect(casts(collect(game, 4000))).toEqual([])
    expect(game.snapshot().character?.hp).toBeLessThan(110)
  })

  it('射程外不施法：射程 3 的法術，怪物走到 3 格內才放', () => {
    const game = hero(lane(8), caster(sure({ ...fireball, range: 3 }, 0), { moveSpeed: 3 }))

    collectUntil(game, found => found.some(event => event.type === 'monster-spell'), 20_000)

    expect(Math.round(game.snapshot().monsters[0]?.x ?? 99)).toBe(3)
  })

  it('沉默的怪物不施法、仍打普通攻擊；沒沉默的對照組會施法', () => {
    const adjacent = parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 1, y: 0 } }])
    const silenced = hero(adjacent, caster(sure(fireball)))
    const control = hero(adjacent, caster(sure(fireball)))
    silenced.dispatch({ type: 'attack', monsterId: 1 })
    silenced.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'hush' } })
    silenced.dispatch({ type: 'use-hotbar', slot: 0 })
    silenced.drainEvents()

    const quiet = collectUntil(silenced, found => found.some(isMonsterAttack))
    const heard = collectUntil(control, found => found.some(isMonsterAttack))

    expect(casts(quiet)).toEqual([])
    expect(quiet.find(isMonsterAttack)).toMatchObject({ damage: 20 })
    expect(casts(heard)).toHaveLength(1)
  })
})
