import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { cast } from './test-companions'
import { createFormGame, formItems, testForms, transform } from './test-forms'
import { bossKind, collect, collectUntil, monsterKind, scriptedRandom, wearing } from './test-support'
import { twoTownWorld } from './test-worlds'

const field = () => parseMap(['.'.repeat(10)], { x: 0, y: 0 })
const armed = { worn: wearing({ weapon: 'sword', body: 'vest' }) }
const packOf = (game: ReturnType<typeof createFormGame>, itemId: string) => game.snapshot().inventory.pack.find(entry => entry.item.id === itemId)?.quantity ?? 0

describe('變身卷軸與形態', () => {
  it('選一個形態使用卷軸：卷軸消耗一張，衍生數值與速度通道併入固定值，事件依序齊全', () => {
    const game = createFormGame(field(), {}, armed)
    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 19, rangedDamage: 10, meleeHit: 21, rangedHit: 11, dodge: 10, defense: 9, hpMax: 110, attackSpeed: 100, moveSpeed: 100 })

    expect(transform(game, 'scrollOne', 'runner')).toEqual({ ok: true })

    expect(packOf(game, 'scrollOne')).toBe(1)
    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 19, meleeHit: 24, rangedHit: 14, dodge: 15, defense: 13, hpMax: 150, attackSpeed: 100, moveSpeed: 120 })
    expect(game.snapshot().form).toEqual({ id: 'runner', name: '迅獸', tier: 1, art: 'ember-moth', modifiers: { defense: 4, hpMax: 40, moveSpeed: 20, dodge: 5, hit: 3 }, weaponClasses: ['melee', 'ranged'], skillRule: 'block', replacementSkillIds: [], remainingMs: 60_000 })
    expect(game.drainEvents().map(event => event.type)).toEqual(['item-used', 'status-applied', 'form-changed', 'save-due'])
  })

  it('攻擊百分比與增益的百分比同一池相加，不互相相乘', () => {
    const game = createFormGame(field(), {}, armed)
    cast(game, 'rally')
    expect(game.snapshot().character?.derived.meleeDamage).toBe(28)

    transform(game, 'scrollOne', 'beast')

    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 32, rangedDamage: 12, attackSpeed: 130 })
  })

  it('效率只看形態自己，不隨角色等級縮放：1 級與 15 級的加成一樣', () => {
    const bonus = (level: number) => {
      const game = createFormGame(field(), { character: { level } }, armed)
      const before = game.snapshot().character?.derived
      transform(game, 'scrollOne', 'runner')
      const after = game.snapshot().character?.derived
      return { defense: (after?.defense ?? 0) - (before?.defense ?? 0), hpMax: (after?.hpMax ?? 0) - (before?.hpMax ?? 0) }
    }

    expect(bonus(1)).toEqual({ defense: 4, hpMax: 40 })
    expect(bonus(15)).toEqual({ defense: 4, hpMax: 40 })
  })

  it('同時只有一個形態：再用一張卷軸選別的形態就取代，時間重算、效果不疊加', () => {
    const game = createFormGame(field(), {}, armed)
    transform(game, 'scrollOne', 'beast')
    game.advance(20_000)
    expect(game.snapshot().form?.remainingMs).toBe(40_000)
    game.drainEvents()

    expect(transform(game, 'scrollOne', 'runner')).toEqual({ ok: true })

    expect(game.snapshot().form).toMatchObject({ id: 'runner', remainingMs: 60_000 })
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 100, defense: 13, meleeDamage: 19 })
    expect(game.drainEvents().filter(event => event.type === 'form-changed')).toEqual([{ type: 'form-changed', formId: 'runner', name: '迅獸' }])
  })

  it('選不到的形態被拒、卷軸不消耗：沒帶形態、階高過卷軸、等級不足、沒有變身階（覺醒）、資料表沒有', () => {
    const game = createFormGame(field(), {}, armed)
    const refusals = [
      transform(game, 'scrollOne'),
      transform(game, 'scrollOne', 'titan'),
      transform(game, 'scrollTwo', 'titan'),
      transform(game, 'scrollOne', 'awakened'),
      transform(game, 'scrollOne', 'dragon'),
    ]

    expect(refusals).toEqual([{ ok: false, reason: 'needs-form' }, ...Array(4).fill({ ok: false, reason: 'form-unavailable' })])
    expect(packOf(game, 'scrollOne')).toBe(2)
    expect(packOf(game, 'scrollTwo')).toBe(1)
    expect(game.snapshot().form).toBeNull()
    expect(game.drainEvents()).toEqual([])
  })

  it('等級達標才選得到：5 級可以用二階卷軸選巨獸，階 1 的形態也可以用二階卷軸選', () => {
    const game = createFormGame(field(), { character: { level: 5 } }, armed)

    expect(transform(game, 'scrollTwo', 'titan')).toEqual({ ok: true })
    expect(game.snapshot().form).toMatchObject({ id: 'titan', tier: 2 })

    const other = createFormGame(field(), { character: { level: 5 } }, armed)
    expect(transform(other, 'scrollTwo', 'beast')).toEqual({ ok: true })
  })

  it('時間到解除：發狀態結束、形態變更與存檔事件，最大 HP 的加成沒了，目前 HP 夾回新上限；持續時間不隨倍率縮放', () => {
    const game = createFormGame(field(), { rates: { exp: 10, gold: 10, drop: 10 } }, armed)
    transform(game, 'scrollOne', 'runner')
    game.dispatch({ type: 'use-item', itemId: 'tonic' })
    expect(game.snapshot().character).toMatchObject({ hp: 140 })
    game.drainEvents()

    const events = collect(game, 59_000)
    expect(events.filter(event => event.type === 'form-changed')).toEqual([])
    expect(game.snapshot().form?.remainingMs).toBe(1000)
    const ended = collect(game, 1100)

    expect(ended.map(event => event.type)).toEqual(['status-ended', 'form-changed', 'save-due'])
    expect(ended.find(event => event.type === 'form-changed')).toEqual({ type: 'form-changed', formId: null, name: null })
    expect(game.snapshot().form).toBeNull()
    expect(game.snapshot().character).toMatchObject({ hp: 110 })
    expect(game.snapshot().character?.derived).toMatchObject({ hpMax: 110, defense: 9, moveSpeed: 100 })
  })

  it('手動解除：不退還卷軸，目前 HP 夾回；身上沒有形態時被拒', () => {
    const game = createFormGame(field(), {}, armed)
    expect(game.dispatch({ type: 'end-form' })).toEqual({ ok: false, reason: 'no-form' })
    transform(game, 'scrollOne', 'runner')
    game.dispatch({ type: 'use-item', itemId: 'tonic' })
    game.drainEvents()

    expect(game.dispatch({ type: 'end-form' })).toEqual({ ok: true })

    expect(game.snapshot().form).toBeNull()
    expect(game.snapshot().character).toMatchObject({ hp: 110 })
    expect(packOf(game, 'scrollOne')).toBe(1)
    expect(game.drainEvents().map(event => event.type)).toEqual(['status-ended', 'form-changed', 'save-due'])
    expect(game.dispatch({ type: 'end-form' })).toEqual({ ok: false, reason: 'no-form' })
  })

  it('死亡時解除：重生後是普通狀態，形態變更事件在死亡事件之前', () => {
    const killer = monsterKind({ behaviour: 'aggressive', attack: 5000, hit: 5000, attackIntervalMs: 500, maxHp: 5000, sightRange: 8, moveSpeed: 6 })
    const game = createFormGame(parseMap(['.'.repeat(10)], { x: 0, y: 0 }, [{ kind: 'killer', at: { x: 2, y: 0 } }]), { monsterKinds: { killer }, random: scriptedRandom(0.5) }, armed)
    transform(game, 'scrollOne', 'runner')
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'player-died'))

    const types = events.map(event => event.type)
    expect(types.indexOf('form-changed')).toBeGreaterThanOrEqual(0)
    expect(types.indexOf('form-changed')).toBeLessThan(types.indexOf('player-died'))
    expect(events.find(event => event.type === 'form-changed')).toEqual({ type: 'form-changed', formId: null, name: null })
    expect(game.snapshot().form).toBeNull()
    expect(game.snapshot().character?.derived.hpMax).toBe(110)
  })

  it('資料錯誤開局就丟例外：進入形態的技能或卷軸引用不存在的形態、階或持續時間，替換規則引用不存在的技能，階表不遞增', () => {
    const enter = (formId: string, durationMs: number) => ({ bad: { name: '壞技能', description: '壞', mpCost: 1, cooldownMs: 0, effect: { kind: 'enter-form' as const, formId, durationMs } } })
    const scroll = (tier: number, durationMs: number) => ({ badScroll: { name: '壞卷軸', kind: 'consumable' as const, rarity: 'common' as const, weight: 1, price: 1, use: { kind: 'transform' as const, tier, durationMs } } })

    expect(() => createFormGame(field(), { skills: enter('dragon', 1000) })).toThrow('進入形態的技能引用了未知的形態')
    expect(() => createFormGame(field(), { skills: enter('beast', 0) })).toThrow('進入形態的持續時間要是正整數')
    expect(() => createFormGame(field(), { items: { ...formItems, ...scroll(9, 1000) } })).toThrow('變身卷軸的階要在階表內')
    expect(() => createFormGame(field(), { items: { ...formItems, ...scroll(1, 0) } })).toThrow('變身卷軸的持續時間要是正整數')
    expect(() => createFormGame(field(), { forms: { ...testForms, bad: { ...testForms.mimic!, skillRule: { kind: 'replace', skillIds: ['nope'] } } } })).toThrow('形態的替換技能不存在')
    expect(() => createFormGame(field(), { formRules: { tierMinLevels: [1, 5, 5, 20] } })).toThrow('變身階的最低角色等級')
  })

  it('換地圖與回城都不解除形態，剩餘時間照走', () => {
    const game = createFormGame(twoTownWorld(), { monsterKinds: { dummy: monsterKind({ maxHp: 40 }), boss: bossKind() }, character: { level: 10 } }, { pack: [{ itemId: 'scrollOne', quantity: 1 }, { itemId: 'scroll', quantity: 1 }] })
    transform(game, 'scrollOne', 'beast')
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))
    expect(game.snapshot().mapId).toBe('fieldA')
    expect(game.snapshot().form).toMatchObject({ id: 'beast' })

    game.dispatch({ type: 'use-item', itemId: 'scroll' })

    expect(game.snapshot().mapId).toBe('alpha')
    expect(game.snapshot().form?.id).toBe('beast')
    expect(game.snapshot().form?.remainingMs).toBeLessThan(60_000)
  })
})
