import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { items } from '../data/items'
import { skills } from '../data/skills'
import { parseMap } from './map'
import { cast } from './test-companions'
import { collect, createGameWithInventory, noGear, testSkills } from './test-support'

const map = parseMap(['...'], { x: 0, y: 0 })
const points = {
  flamespeaker: { str: 0, dex: 0, con: 0, int: 8, spi: 8 },
  warden: { str: 6, dex: 2, con: 4, int: 0, spi: 0 },
  ashhunter: { str: 0, dex: 6, con: 6, int: 0, spi: 0 },
  lampbearer: { str: 0, dex: 0, con: 0, int: 7, spi: 8 },
}

function reader(classId: keyof typeof points, level: number, pack: string[], learned: string[] = []) {
  return createGameWithInventory(map, { gold: 0, pack: pack.map(itemId => ({ itemId, quantity: 1 })), ...noGear }, {
    classId, points: points[classId], classes, items, skills: { ...skills, gag: testSkills.gag },
    character: { level, hp: 10, mp: 32 }, learned,
  })
}

describe('增益法術', () => {
  it('疾行術受沉默限制，無目標也能施放，扣魔力並進入冷卻', () => {
    const game = reader('flamespeaker', 4, [], ['swift-wind', 'gag'])
    expect(cast(game, 'gag')).toEqual({ ok: true })
    expect(cast(game, 'swift-wind')).toEqual({ ok: false, reason: 'silenced' })
    expect(game.snapshot().character?.mp).toBe(31)
    collect(game, 3000)
    const mp = game.snapshot().character!.mp
    expect(cast(game, 'swift-wind')).toEqual({ ok: true })
    expect(game.snapshot().character).toMatchObject({ mp: mp - 12, derived: { attackSpeed: 125, moveSpeed: 125 } })
    expect(cast(game, 'swift-wind')).toEqual({ ok: false, reason: 'on-cooldown' })
  })

  it('藥水與疾行術最後一次生效，重施從頭計時，到期還原', () => {
    const game = reader('flamespeaker', 4, ['green-potion'], ['swift-wind'])
    expect(game.dispatch({ type: 'use-item', itemId: 'green-potion' })).toEqual({ ok: true })
    expect(cast(game, 'swift-wind')).toEqual({ ok: true })
    expect(game.snapshot().buffs).toEqual([{ skillId: 'swift-wind', name: '疾行術', remainingMs: 180_000 }])
    collect(game, 10_000)
    expect(cast(game, 'swift-wind')).toEqual({ ok: true })
    collect(game, 179_990)
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 125, moveSpeed: 125 })
    collect(game, 10)
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 100, moveSpeed: 100 })
  })

  it('守爐衛不能從書學會疾行術', () => {
    const game = reader('warden', 10, ['book-swift-wind'])
    expect(game.dispatch({ type: 'use-item', itemId: 'book-swift-wind' })).toEqual({ ok: false, reason: 'class-not-allowed' })
  })

  it.each([
    ['flamespeaker', 4, 'swift-wind', 12, 180, { attackSpeed: 25, moveSpeed: 25 }],
    // 力量 16 → 19 跨過 18，敏捷 18 → 21 跨過 19 和 21。
    ['warden', 3, 'giant-strength', 8, 300, { meleeDamage: 1, carryCapacity: 10 }],
    ['ashhunter', 3, 'cats-grace', 8, 300, { rangedDamage: 2, dodge: 1 }],
    ['warden', 6, 'stone-skin', 10, 240, { defense: 5 }],
    ['ashhunter', 9, 'blade-blessing', 12, 240, { meleeDamage: 4, rangedDamage: 4 }],
    ['lampbearer', 3, 'clear-mind', 10, 180, { mpRegen: 3 }],
    ['lampbearer', 4, 'life-bloom', 16, 30, {}],
    ['flamespeaker', 8, 'arcane-fire', 14, 180, { magicDamage: 5 }],
  ] as const)('%s 在 %i 級能讀書學會 %s 並對自己施放', (role, level, id, mpCost, seconds, bonuses) => {
    const itemId = 'book-' + id
    const read = { type: 'use-item', itemId } as const
    expect(reader(role, level - 1, [itemId]).dispatch(read)).toEqual({ ok: false, reason: 'level-too-low' })
    const game = reader(role, level, [itemId])
    expect(game.snapshot().skills.map(skill => skill.id)).not.toContain(id)
    expect(game.dispatch(read)).toEqual({ ok: true })
    const before = game.snapshot().character!
    expect(cast(game, id)).toEqual({ ok: true })
    const after = game.snapshot().character!
    expect(after.mp).toBe(before.mp - mpCost)
    expect(after.attributes).toEqual(before.attributes)
    expect(game.snapshot().buffs).toMatchObject([{ skillId: id, remainingMs: seconds * 1000 }])
    expect(cast(game, id)).toEqual({ ok: false, reason: 'on-cooldown' })
    for (const [key, amount] of Object.entries(bonuses)) {
      const stat = key as keyof typeof after.derived
      expect(after.derived[stat] - before.derived[stat], key).toBe(amount)
    }
    if (id === 'life-bloom') {
      const unbuffed = reader(role, level, [])
      collect(unbuffed, 1000)
      collect(game, 1000)
      expect(game.snapshot().character!.hp - unbuffed.snapshot().character!.hp).toBe(1)
    }
  })
})
