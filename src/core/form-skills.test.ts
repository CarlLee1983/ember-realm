import { describe, expect, it } from 'vitest'
import type { Skills } from '../data/skills'
import type { Game } from './game'
import { parseMap } from './map'
import { cast } from './test-companions'
import { createFormGame, transform } from './test-forms'
import { collect, collectUntil, monsterKind, scriptedRandom, wearing } from './test-support'

const field = () => parseMap(['.'.repeat(10)], { x: 0, y: 0 })
const armed = { worn: wearing({ weapon: 'sword', body: 'vest' }) }
const bowed = { worn: wearing({ weapon: 'bow', body: 'vest' }, { itemId: 'arrow', quantity: 50 }) }

/** 速度通道的測試增益：出手速度 +100（剛好到上限）與 +150（超過上限）。 */
const hasteSkills: Skills = {
  haste100: { name: '疾風百', description: '出手速度 +100', mpCost: 1, cooldownMs: 0, effect: { kind: 'buff', durationMs: 60_000, bonuses: { attackSpeed: 100 } } },
  haste150: { name: '疾風百五', description: '出手速度 +150', mpCost: 1, cooldownMs: 0, effect: { kind: 'buff', durationMs: 60_000, bonuses: { attackSpeed: 150 } } },
}

describe('形態的技能集規則', () => {
  it('封鎖：職業技能被拒（形態封鎖）且 MP 與冷卻都不動，藥水照常可用，解除後技能立刻可用', () => {
    const game = createFormGame(field(), {}, armed)
    transform(game, 'scrollOne', 'beast')
    const mp = game.snapshot().character?.mp
    game.drainEvents()

    expect(cast(game, 'rally')).toEqual({ ok: false, reason: 'form-blocked' })

    expect(game.snapshot().character?.mp).toBe(mp)
    expect(game.drainEvents()).toEqual([])
    expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: true })
    game.dispatch({ type: 'end-form' })
    expect(cast(game, 'rally')).toEqual({ ok: true })
  })

  it('保留：覺醒形態中職業技能照常可用', () => {
    const game = createFormGame(field(), {}, armed)

    expect(cast(game, 'awaken')).toEqual({ ok: true })

    expect(game.snapshot().form).toMatchObject({ id: 'awakened', tier: null, skillRule: 'keep', remainingMs: 30_000 })
    expect(cast(game, 'rally', 1)).toEqual({ ok: true })
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 125, moveSpeed: 115, dodge: 20, meleeDamage: 19 + 3 + 9 })
  })

  it('進入形態的技能不受封鎖：道具形態中施放就直接取代，時間重算，不先解除', () => {
    const game = createFormGame(field(), {}, armed)
    transform(game, 'scrollOne', 'beast')
    game.advance(10_000)
    game.drainEvents()

    expect(cast(game, 'awaken')).toEqual({ ok: true })

    expect(game.snapshot().form).toMatchObject({ id: 'awakened', remainingMs: 30_000 })
    expect(game.drainEvents().filter(event => event.type === 'form-changed')).toEqual([{ type: 'form-changed', formId: 'awakened', name: '覺醒' }])
  })

  it('替換：快捷欄第 n 格改放形態列的第 n 個技能，存檔的快捷欄不動，沒列的格子被封鎖，解除就還原', () => {
    const game = createFormGame(field(), {}, armed)
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'smash' } })
    game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'skill', skillId: 'rally' } })
    cast(game, 'mask', 2)
    game.drainEvents()

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    expect(game.drainEvents().filter(event => event.type === 'skill-used')).toEqual([{ type: 'skill-used', skillId: 'guard', name: '護身' }])
    expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: false, reason: 'form-blocked' })
    expect(game.snapshot().hotbar.slice(0, 2).map(slot => slot?.kind === 'skill' && slot.skill.id)).toEqual(['smash', 'rally'])

    game.dispatch({ type: 'end-form' })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-target-in-range' })
  })
})

describe('形態的武器類別限制', () => {
  it('手上武器的類別不在形態的可用類別內：武器加成不算、防具照算，卸下形態就還原，背包與身上裝備都不動', () => {
    const game = createFormGame(field(), {}, bowed)
    expect(game.snapshot().character?.derived).toMatchObject({ rangedDamage: 15, rangedHit: 13, meleeDamage: 15, defense: 9 })

    const gearBefore = game.save(new Date(0))?.inventory

    transform(game, 'scrollOne', 'beast')
    expect(game.snapshot().character?.derived).toMatchObject({ rangedDamage: 12, rangedHit: 11, meleeDamage: 18, defense: 9 })
    expect(game.save(new Date(0))?.inventory).toEqual({ ...gearBefore, pack: expect.anything() })
    expect(game.save(new Date(0))?.inventory.equipment.weapon).toEqual([{ itemId: 'bow', enhancement: 0 }])

    game.dispatch({ type: 'end-form' })
    expect(game.snapshot().character?.derived).toMatchObject({ rangedDamage: 15, rangedHit: 13, meleeDamage: 15 })
  })

  it('只能用遠程武器的形態：近戰武器不計加成，遠程可用的形態保留武器加成', () => {
    const melee = createFormGame(field(), {}, armed)
    transform(melee, 'scrollOne', 'marksman')
    expect(melee.snapshot().character?.derived).toMatchObject({ meleeDamage: 15, defense: 9 })

    const ranged = createFormGame(field(), {}, bowed)
    transform(ranged, 'scrollOne', 'runner')
    expect(ranged.snapshot().character?.derived).toMatchObject({ rangedDamage: 15, rangedHit: 16, defense: 13 })
  })

  it('不可用的弓視為徒手：變身後要走到貼身才出手，沒變身時站在原地就射得到', () => {
    const dummy = monsterKind({ maxHp: 9000, attackIntervalMs: 600_000, defense: 0 })
    const strikeFrom = (shapeShift: boolean) => {
      const game = createFormGame(parseMap(['.'.repeat(8)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 5, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) }, bowed)
      if (shapeShift) transform(game, 'scrollOne', 'beast')
      game.dispatch({ type: 'attack', monsterId: 1 })
      collectUntil(game, found => found.some(event => event.type === 'attack' && event.attacker.kind === 'player'))
      return game.snapshot().player.x
    }

    expect(strikeFrom(false)).toBe(0)
    expect(strikeFrom(true)).toBeGreaterThanOrEqual(3.5)
  })
})

describe('速度通道', () => {
  const dummy = monsterKind({ maxHp: 9000, attackIntervalMs: 600_000, defense: 0 })
  const hitsIn10s = (prepare: (game: Game) => void) => {
    const game = createFormGame(parseMap(['.'.repeat(4)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5), skills: hasteSkills, learned: Object.keys(hasteSkills) }, armed)
    prepare(game)
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.drainEvents()
    return collect(game, 10_000).filter(event => event.type === 'attack' && event.attacker.kind === 'player').length
  }

  it('形態加速與增益相加再夾在 +100%：猛獸加疾風百五與只有疾風百，出手次數一樣，兩者都比原速快', () => {
    const base = hitsIn10s(() => {})
    const beast = hitsIn10s(game => void transform(game, 'scrollOne', 'beast'))
    const haste = hitsIn10s(game => void cast(game, 'haste100'))
    const both = hitsIn10s(game => {
      cast(game, 'haste150')
      transform(game, 'scrollOne', 'beast')
    })

    expect([base, beast, haste, both]).toEqual([10, 13, 20, 20])
  })

  it('形態加速與減速狀態相加：攻速 +30 遇到減速 50%，通道合計 -20；減速結束回到 +30', () => {
    const game = createFormGame(field(), { learned: ['hobble'] }, armed)
    expect(cast(game, 'hobble')).toEqual({ ok: true })
    transform(game, 'scrollOne', 'beast')

    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 80, moveSpeed: 50 })
    game.advance(4100)
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 130, moveSpeed: 100 })
  })
})
