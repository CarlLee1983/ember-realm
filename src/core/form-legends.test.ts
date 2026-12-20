import { describe, expect, it } from 'vitest'
import { forms, formRules, formStyles } from '../data/forms'
import { skills } from '../data/skills'
import { items } from '../data/items'
import { selectableForms } from './forms'
import { parseMap } from './map'
import { collect, createGameWithInventory, monsterKind, scriptedRandom, testItems, testSkills, wearing } from './test-support'

const field = parseMap(['...'], { x: 0, y: 0 })
const itemId = 'transform-scroll-4'
const lesser = 'transform-scroll-3'
const options = { items: { ...testItems, [itemId]: items[itemId], [lesser]: items[lesser] } }
const start = (level: number) => createGameWithInventory(field, {
  gold: 0, pack: [{ itemId, quantity: 1 }, { itemId: lesser, quantity: 1 }], ...wearing({ weapon: 'sword' }),
}, { ...options, character: { level } })
const legends = ['harbor-bulwark', 'aurora-archer', 'wind-duelist', 'knell-knight']

describe('四階變身卷軸的傳奇形態', () => {
  it('四階卷軸保留原本形態名稱，造型以裂燼和霜隼辨認', () => {
    expect(formStyles).toMatchObject({ 'knell-knight': '裂燼', 'aurora-archer': '霜隼' })
    expect(forms['knell-knight'].name).toBe('喪鐘騎士形')
    expect(forms['aurora-archer'].name).toBe('極光弓衛形')
  })

  it.each(legends)('%s 需要四階卷軸與 41 級，拒絕不消耗', (formId) => {
    const young = start(40)
    const use = { type: 'use-item', formId, itemId } as const
    const denied = { ok: false, reason: 'form-unavailable' }
    expect(young.dispatch(use)).toEqual(denied)
    expect(young.snapshot().inventory.pack).toHaveLength(2)
    expect(young.snapshot().form).toBeNull()
    const mature = start(41)
    expect(mature.dispatch({ ...use, itemId: lesser })).toEqual(denied)
    expect(mature.dispatch(use)).toEqual({ ok: true })
    expect(mature.snapshot().inventory.pack.map(slot => slot.item.id)).toEqual([lesser])
    expect(mature.snapshot().form).toMatchObject({ id: formId, remainingMs: 600_000, skillRule: 'block' })
  })
  it('同樣裝弓，極光弓衛形射箭消耗彈藥，喪鐘騎士形的徒手攻擊不消耗', () => {
    for (const [formId, remaining] of [['aurora-archer', 2], ['knell-knight', 3]] as const) {
      const map = parseMap(['...'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
      const game = createGameWithInventory(map, {
        gold: 0, pack: [{ itemId, quantity: 1 }], ...wearing({ weapon: 'bow' }, { itemId: 'arrow', quantity: 3 }),
      }, { ...options, character: { level: 41 }, monsterKinds: { dummy: monsterKind({ maxHp: 10000, attack: 0 }) } })
      expect(game.dispatch({ type: 'use-item', itemId, formId })).toEqual({ ok: true })
      game.dispatch({ type: 'attack', monsterId: 1 })
      expect(collect(game, 100).filter(event => event.type === 'attack' && event.attacker.kind === 'player')).toHaveLength(1)
      expect(game.snapshot().inventory.ammo?.quantity).toBe(remaining)
    }
  })

  it('同一把劍攻擊三秒，常態出手三次，喪鐘騎士形六次', () => {
    function swings(transformed: boolean) {
      const map = parseMap(['...'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
      const game = createGameWithInventory(map, {
        gold: 0, pack: [{ itemId, quantity: 1 }], ...wearing({ weapon: 'sword' }),
      }, { ...options, character: { level: 41 }, monsterKinds: { dummy: monsterKind({ maxHp: 10000, attack: 0 }) } })
      if (transformed) expect(game.dispatch({ type: 'use-item', itemId, formId: 'knell-knight' })).toEqual({ ok: true })
      game.dispatch({ type: 'attack', monsterId: 1 })
      return collect(game, 3000).filter(event => event.type === 'attack' && event.attacker.kind === 'player').length
    }
    expect([swings(false), swings(true)]).toEqual([3, 6])
  })
  it('41 級喪鐘騎士形提供最快攻速，解除後復原', () => {
    const game = start(41)
    const choices = selectableForms(forms, formRules, 4, 41)
    expect(choices).toHaveLength(44)
    expect(choices.filter(form => (form.modifiers.attackSpeed ?? 0) >= 85).map(form => form.id)).toEqual(['knell-knight'])
    const base = game.snapshot().character!.derived
    expect(game.dispatch({ type: 'use-item', formId: 'knell-knight', itemId })).toEqual({ ok: true })
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: base.attackSpeed + 85, meleeHit: base.meleeHit + 17 })
    expect(game.snapshot().character!.derived.meleeDamage).toBeGreaterThan(base.meleeDamage)
    expect(game.dispatch({ type: 'end-form' })).toEqual({ ok: true })
    expect(game.snapshot().character?.derived).toEqual(base)
  })
})

describe('極光弓衛攻速比較', () => {
  function bowGame() {
    const map = parseMap(['.......'], { x: 0, y: 0 }, [3, 4, 5].map(x => ({ kind: 'dummy', at: { x, y: 0 } })))
    return createGameWithInventory(map, {
      gold: 0, pack: [{ itemId, quantity: 1 }], ...wearing({ weapon: 'bow' }, { itemId: 'arrow', quantity: 30 }),
    }, {
      ...options, character: { level: 41 }, random: scriptedRandom(0.99, 0.5),
      monsterKinds: { dummy: monsterKind({ maxHp: 10000, attack: 0 }) },
      skills: { ...testSkills, multishot: skills.multishot, 'arrow-rain': skills['arrow-rain'] },
      learned: ['multishot', 'arrow-rain'],
    })
  }

  it.each([[false, 3], [true, 5]] as const)('同一把弓射擊三秒，變身極光弓衛 %s，出手和耗箭各 %i 次', (transformed, count) => {
    const game = bowGame()
    if (transformed) expect(game.dispatch({ type: 'use-item', itemId, formId: 'aurora-archer' })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
    const events = collect(game, 3000)
    expect(events.filter(e => e.type === 'attack' && e.attacker.kind === 'player' && e.ranged && e.skillId === undefined)).toHaveLength(count)
    expect(game.snapshot().inventory.ammo?.quantity).toBe(30 - count)
  })

  it.each([['multishot', 3], ['arrow-rain', 6]] as const)('%s 的每一擊不計入普攻，同批普攻揮空仍計一次', (skillId, cost) => {
    const game = bowGame()
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    game.advance(100)
    const shots = game.drainEvents().filter(e => e.type === 'attack' && e.attacker.kind === 'player' && !e.magic)
    expect(shots).toHaveLength(4)
    expect(shots.filter(e => e.type === 'attack' && e.skillId === skillId)).toHaveLength(3)
    expect(shots.filter(e => e.type === 'attack' && e.skillId === undefined)).toMatchObject([{ hit: false }])
    expect(game.snapshot().inventory.ammo?.quantity).toBe(30 - cost - 1)
  })
})
