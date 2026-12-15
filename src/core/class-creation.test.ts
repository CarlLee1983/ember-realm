import { describe, expect, it } from 'vitest'
import type { ClassDef } from '../data/classes'
import { parseMap } from './map'
import { createGameWithCharacter, createTestGame, noStarterKit, testClasses, wardenPoints } from './test-support'

const map = parseMap(['.....'], { x: 0, y: 0 })

const archer: ClassDef = { ...testClasses.rogue!, name: '射手', weaponTypes: ['bow', 'one-handed-blade'], attributes: { str: 7, dex: 12, con: 8, int: 6, spi: 7 }, creation: { points: 10, cap: 14, capOverrides: { dex: 18 } }, skills: [{ skillId: 'smash', minLevel: 1, starter: true }, { skillId: 'guard', minLevel: 4 }] }
const classes = { ...testClasses, archer }
const archerPoints = { str: 0, dex: 6, con: 2, int: 0, spi: 2 }

describe('建角帶職業', () => {
  it('依指令的職業 id 取職業資料：名稱、基礎屬性、起手技能都來自那個職業', () => {
    const game = createTestGame(map, { classes })

    const result = game.dispatch({ type: 'create-character', name: '艾倫', classId: 'archer', points: archerPoints })

    expect(result).toEqual({ ok: true })
    expect(game.snapshot().character).toMatchObject({ classId: 'archer', className: '射手', attributes: { str: 7, dex: 18, con: 10, int: 6, spi: 9 } })
    expect(game.snapshot().skills.map(skill => skill.id)).toEqual(['smash'])
  })

  it('點數總和與各屬性上限讀被選職業的資料：同一組配點對守爐衛可以、對射手被拒', () => {
    const points = { str: 6, dex: 2, con: 4, int: 0, spi: 0 }

    expect(createTestGame(map, { classes }).dispatch({ type: 'create-character', name: '艾倫', classId: 'warden', points })).toEqual({ ok: true })
    expect(createTestGame(map, { classes }).dispatch({ type: 'create-character', name: '艾倫', classId: 'archer', points })).toEqual({ ok: false, reason: 'points-sum-mismatch' })
    expect(createTestGame(map, { classes }).dispatch({ type: 'create-character', name: '艾倫', classId: 'archer', points: archerPoints })).toEqual({ ok: true })
    expect(createTestGame(map, { classes }).dispatch({ type: 'create-character', name: '艾倫', classId: 'archer', points: { str: 8, dex: 0, con: 2, int: 0, spi: 0 } })).toEqual({ ok: false, reason: 'attribute-over-cap' })
  })

  it.each([['不存在的職業', 'jedi'], ['空字串', ''], ['原型鏈上的鍵', 'constructor'], ['繼承來的鍵', '__proto__']])('%s：拒絕並回報未知職業，角色維持不存在', (_label, classId) => {
    const game = createTestGame(map, { classes })

    expect(game.dispatch({ type: 'create-character', name: '艾倫', classId, points: wardenPoints })).toEqual({ ok: false, reason: 'unknown-class' })
    expect(game.snapshot().character).toBeNull()
    expect(game.snapshot().skills).toEqual([])
  })

  it('檢查順序：名稱先於職業，職業先於配點', () => {
    const game = createTestGame(map, { classes })
    const none = { str: 0, dex: 0, con: 0, int: 0, spi: 0 }

    expect(game.dispatch({ type: 'create-character', name: '', classId: 'jedi', points: none })).toEqual({ ok: false, reason: 'invalid-name' })
    expect(game.dispatch({ type: 'create-character', name: '艾倫', classId: 'jedi', points: none })).toEqual({ ok: false, reason: 'unknown-class' })
    expect(game.dispatch({ type: 'create-character', name: '艾倫', classId: 'warden', points: none })).toEqual({ ok: false, reason: 'points-sum-mismatch' })
  })

  it('建角後沒有換職業的路徑：再建角被拒，職業不變；存檔讀回還是同一個職業', () => {
    const game = createGameWithCharacter(map, { classes })

    expect(game.dispatch({ type: 'create-character', name: '別人', classId: 'rogue', points: { str: 12, dex: 0, con: 0, int: 0, spi: 0 } })).toEqual({ ok: false, reason: 'character-exists' })
    expect(game.snapshot().character).toMatchObject({ classId: 'warden', className: '守爐衛' })
    expect(game.save(new Date('2026-12-14T00:00:00.000Z'))?.character.classId).toBe('warden')
  })

  it('createGameWithCharacter 可以指定職業；職業的起始配備才會發', () => {
    const kit = { gold: 5, items: [{ itemId: 'potion', quantity: 3 }], hotbar: [{ kind: 'skill' as const, skillId: 'smash' }, null, null, null, null, null, null, null] }
    const game = createGameWithCharacter(map, { classes: { ...classes, archer: { ...archer, starterKit: kit } }, classId: 'archer', points: archerPoints })

    expect(game.snapshot().character?.classId).toBe('archer')
    expect(game.snapshot().inventory.gold).toBe(5)
    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'potion' }, quantity: 3 }])
    expect(game.snapshot().hotbar[0]).toMatchObject({ kind: 'skill', skill: { id: 'smash' } })
  })

  it('起始配備可以直接穿上武器、放好彈藥：建角時武器在武器欄、箭在彈藥欄，不佔背包', () => {
    const kit = { ...noStarterKit, items: [{ itemId: 'potion', quantity: 1 }], equipped: ['bow'], ammo: { itemId: 'arrow', quantity: 30 } }
    const game = createGameWithCharacter(map, { classes: { ...classes, archer: { ...archer, starterKit: kit } }, classId: 'archer', points: archerPoints })
    const { inventory } = game.snapshot()

    expect(inventory.equipment.weapon?.[0]).toMatchObject({ id: 'bow' })
    expect(inventory.weaponType).toBe('bow')
    expect(inventory.ammo).toMatchObject({ item: { id: 'arrow' }, quantity: 30 })
    expect(inventory.pack).toMatchObject([{ item: { id: 'potion' }, quantity: 1 }])
    expect(inventory.weight).toBe(3 + 30 * 0.1 + 2)
  })

  it('起始配備穿不上去（職業不能用）是資料錯誤，開局就丟例外', () => {
    const kit = { ...noStarterKit, equipped: ['twins'] }

    expect(() => createTestGame(map, { classes: { ...classes, archer: { ...archer, starterKit: kit } } })).toThrow('起始配備的裝備')
  })
})
