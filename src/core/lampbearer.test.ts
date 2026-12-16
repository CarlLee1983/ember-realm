import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { companionSlotRules } from '../data/companions'
import { items } from '../data/items'
import { skills } from '../data/skills'
import type { Game } from './game'
import { parseMap } from './map'
import { cast } from './test-companions'
import { castOn } from './test-allies'
import { createGameWithInventory, monsterKind, wearing, type TestGameOptions } from './test-support'

/**
 * 執燈者（見 GLOSSARY「友方範圍」「同伴強化」「名額」）與焰語者的三階召喚術，用正式的職業、技能、道具與同伴資料玩一遍：
 * 治癒加成、友方範圍與單體、號令與喚歸、燈靈、統御、眾燈齊明的持續回復。
 */

const row = '.'.repeat(12)
const dummy = monsterKind({ maxHp: 90_000, attackIntervalMs: 600_000, defense: 2 })
const formal = { items, skills, classes }
const points = { str: 2, dex: 2, con: 3, int: 5, spi: 3 }
const learnedByDefault = ['lamp-valor', 'rally-command', 'recall-companions', 'lamp-wisp', 'mass-mend', 'ember-aegis', 'dominion', 'all-lamps']

/** 正式資料的執燈者（智 14、精 13），站在 (0,0)，木樁在 (1,0)；level 預設 41 讓全部技能學得會，手持灰燼燈杖。 */
function bearer(options: TestGameOptions = {}, worn: { weapon?: string } = { weapon: 'ash-lampstaff' }): Game {
  const map = parseMap([row, row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 1 } }])
  return createGameWithInventory(map, { gold: 0, pack: [], ...wearing(worn) }, { ...formal, classId: 'lampbearer', points, monsterKinds: { dummy }, character: { level: 41, hp: 60, mp: 400 }, learned: learnedByDefault, ...options })
}

const derivedOf = (game: Game) => game.snapshot().character?.derived
const hpOf = (game: Game) => game.snapshot().character?.hp ?? 0

describe('執燈者：治癒加成', () => {
  it('燈火回春的回復量 = 技能基礎 28 + 智力階梯的魔法傷害 + 燈杖的治癒加成，指定自己時只治療自己', () => {
    const staff = bearer()
    const bare = bearer({}, {})
    const { magicDamage = 0, healBonus = 0 } = derivedOf(staff) ?? {}

    expect(healBonus).toBe(2)
    expect(derivedOf(bare)?.healBonus).toBe(0)
    expect(magicDamage).toBeGreaterThan(0)
    expect(castOn(staff, 'lamp-mend', 'self')).toEqual({ ok: true })
    expect(castOn(bare, 'lamp-mend', 'self')).toEqual({ ok: true })

    expect(hpOf(staff)).toBe(60 + 28 + magicDamage + 2)
    expect(hpOf(bare)).toBe(60 + 28 + magicDamage)
  })

  it('沒指定對象時治療血量比例最低的同伴，同伴的 HP 補到上限為止', () => {
    const game = bearer()
    cast(game, 'lamp-wisp', 7)
    const [wisp] = game.snapshot().companions
    expect(wisp).toMatchObject({ kind: 'lamp-wisp', name: '燈靈', slots: 1 })

    expect(castOn(game, 'lamp-mend')).toEqual({ ok: true })

    expect(hpOf(game)).toBe(60)
    expect(game.snapshot().companions[0]?.hp).toBe(wisp?.maxHp)
  })
})

describe('執燈者：友方範圍', () => {
  it('燈火庇護：玩家與範圍內的同伴一起防禦 +4、傷害減免 +8，敵人不受影響', () => {
    const game = bearer()
    cast(game, 'lamp-wisp', 7)
    const before = derivedOf(game)

    expect(castOn(game, 'lamp-ward')).toEqual({ ok: true })

    expect(derivedOf(game)).toMatchObject({ defense: (before?.defense ?? 0) + 4, damageReduction: (before?.damageReduction ?? 0) + 8 })
    expect(game.snapshot().companions[0]?.buffs).toEqual([{ skillId: 'lamp-ward', name: '燈火庇護', remainingMs: 30_000 }])
    expect(game.snapshot().monsters.map(monster => monster.statuses)).toEqual([[]])
  })

  it('護燼：帶同伴編號只護那一隻，沒帶時自身圓內的友方（玩家與同伴）都得到護盾', () => {
    const one = bearer()
    cast(one, 'lamp-wisp', 7)
    expect(castOn(one, 'ember-aegis', 1)).toEqual({ ok: true })
    expect(one.snapshot().companions[0]?.shield).toBeGreaterThan(0)
    expect(one.snapshot().statuses.some(status => status.kind === 'shield')).toBe(false)

    const area = bearer()
    cast(area, 'lamp-wisp', 7)
    expect(castOn(area, 'ember-aegis')).toEqual({ ok: true })
    expect(area.snapshot().companions[0]?.shield).toBeGreaterThan(0)
    expect(area.snapshot().statuses.find(status => status.kind === 'shield')?.strength).toBeGreaterThan(0)
  })

  it('群癒：範圍內每個對象各自算治癒量', () => {
    const game = bearer()
    cast(game, 'lamp-wisp', 7)
    const { magicDamage = 0, healBonus = 0 } = derivedOf(game) ?? {}

    expect(castOn(game, 'mass-mend')).toEqual({ ok: true })

    expect(hpOf(game)).toBe(60 + 22 + magicDamage + healBonus)
    expect(game.snapshot().companions[0]?.hp).toBe(game.snapshot().companions[0]?.maxHp)
  })

  it('眾燈齊明：攻擊 +20%、傷害減免 +15、每秒回復 2% 最大 HP，持續 40 秒，同伴也吃', () => {
    const lit = bearer()
    const unlit = bearer()
    for (const game of [lit, unlit]) cast(game, 'lamp-wisp', 7)
    unlit.advance(3000)
    const before = derivedOf(lit)

    expect(castOn(lit, 'all-lamps')).toEqual({ ok: true })
    lit.advance(3000)

    expect(derivedOf(lit)).toMatchObject({ meleeDamage: (before?.meleeDamage ?? 0) + Math.floor(((before?.meleeDamage ?? 0) * 20) / 100), damageReduction: (before?.damageReduction ?? 0) + 15 })
    expect(hpOf(lit) - hpOf(unlit)).toBe(3 * Math.floor(((before?.hpMax ?? 0) * 2) / 100))
    expect(lit.snapshot().companions[0]?.buffs).toEqual([{ skillId: 'all-lamps', name: '眾燈齊明', remainingMs: 37_000 }])

    lit.advance(37_000)
    expect(lit.snapshot().buffs).toEqual([])
    const after = hpOf(lit)
    lit.advance(1000)
    expect(hpOf(lit) - after).toBeLessThan(Math.floor(((before?.hpMax ?? 0) * 2) / 100) + 1)
  })
})

describe('執燈者：帶領同伴', () => {
  it('號令：沒有同伴被拒（沒有同伴）、不扣 MP；有同伴時全部改打鎖定的目標並得到攻擊增益', () => {
    const game = bearer()
    game.dispatch({ type: 'attack', monsterId: 1 })
    const mp = game.snapshot().character?.mp

    expect(cast(game, 'rally-command')).toEqual({ ok: false, reason: 'no-companions' })
    expect(game.snapshot().character?.mp).toBe(mp)

    cast(game, 'lamp-wisp', 1)
    expect(cast(game, 'rally-command', 2)).toEqual({ ok: true })
    expect(game.snapshot().companions[0]).toMatchObject({ mode: 'attack', target: 1, buffs: [{ skillId: 'rally-command', name: '號令', remainingMs: 10_000 }] })
  })

  it('喚歸：沒有同伴被拒；同伴離得遠時立刻出現在玩家旁', () => {
    const game = bearer()

    expect(cast(game, 'recall-companions')).toEqual({ ok: false, reason: 'no-companions' })
    cast(game, 'lamp-wisp', 1)
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
    expect(cast(game, 'recall-companions', 2)).toEqual({ ok: true })
    expect(game.snapshot().companions[0]).toMatchObject({ pending: false })
  })

  it('燈靈：一隻射程 4 的弱遠程同伴佔 1 格、3 分鐘；重施只刷新時限不多佔名額', () => {
    const game = bearer()

    expect(cast(game, 'lamp-wisp')).toEqual({ ok: true })
    expect(game.snapshot().companions).toMatchObject([{ kind: 'lamp-wisp', slots: 1, remainingMs: 180_000, hireId: null }])
    game.advance(60_000)
    game.advance(10_000)
    expect(cast(game, 'lamp-wisp', 1)).toEqual({ ok: true })

    expect(game.snapshot().companions).toHaveLength(1)
    expect(game.snapshot().companions[0]?.remainingMs).toBe(180_000)
    expect(game.snapshot().companionSlots.used).toBe(1)
  })

  it('燈靈的強度只看角色等級：41 級比 16 級的最大 HP 高', () => {
    const high = bearer()
    const low = bearer({ character: { level: 16, hp: 60, mp: 400 } })
    cast(high, 'lamp-wisp')
    cast(low, 'lamp-wisp')

    expect(high.snapshot().companions[0]?.maxHp).toBeGreaterThan(low.snapshot().companions[0]?.maxHp ?? Infinity)
  })

  it('統御：同伴強化 +20%、名額多 1 格；沒學統御時沒有這兩項', () => {
    const learned = learnedByDefault.filter(skillId => skillId !== 'dominion')
    const without = bearer({ learned })
    const withIt = bearer()

    expect(derivedOf(without)?.companionPowerPct).toBe(0)
    expect(derivedOf(withIt)?.companionPowerPct).toBe(20)
    expect(withIt.snapshot().companionSlots.total - without.snapshot().companionSlots.total).toBe(1)
  })

  it('名額：執燈者 1 級 2 格（基本 1 加職業 1），學統御後 3 格；焰語者 1 級 4 格', () => {
    const level1 = (classId: string, learned: readonly string[] = []) => createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold: 0, pack: [], ...wearing({}) }, { ...formal, classId, points: classId === 'lampbearer' ? points : { str: 0, dex: 2, con: 0, int: 8, spi: 6 }, learned })

    expect(level1('lampbearer').snapshot().companionSlots).toEqual({ used: 0, total: 2 })
    expect(level1('lampbearer', ['dominion']).snapshot().companionSlots).toEqual({ used: 0, total: 3 })
    expect(level1('flamespeaker').snapshot().companionSlots).toEqual({ used: 0, total: 4 })
  })
})

describe('焰語者的三階召喚術', () => {
  const caller = (level: number, learned: readonly string[]) => {
    const map = parseMap([row, row], { x: 0, y: 0 }, [])
    return createGameWithInventory(map, { gold: 0, pack: [], ...wearing({}) }, { ...formal, classId: 'flamespeaker', points: { str: 0, dex: 2, con: 0, int: 8, spi: 6 }, character: { level, hp: 60, mp: 400 }, learned })
  }

  it('低階喚燼焰靈：一隻佔 1 格、3 分鐘', () => {
    const game = caller(12, ['call-cinder-wisp'])

    expect(cast(game, 'call-cinder-wisp')).toEqual({ ok: true })
    expect(game.snapshot().companions).toMatchObject([{ kind: 'cinder-wisp', slots: 1, remainingMs: 180_000 }])
  })

  it('中階喚灰燼僕從：三隻共佔 3 格、2 分鐘，有冷卻；名額不夠整筆拒絕且不扣 MP', () => {
    const game = caller(26, ['call-ash-thralls', 'call-cinder-wisp'])
    const mp = game.snapshot().character?.mp

    expect(cast(game, 'call-ash-thralls')).toEqual({ ok: true })
    expect(game.snapshot().companions.map(companion => [companion.kind, companion.slots, companion.remainingMs])).toEqual([['ash-thrall', 1, 120_000], ['ash-thrall', 1, 120_000], ['ash-thrall', 1, 120_000]])
    expect(game.snapshot().character?.mp).toBe((mp ?? 0) - (skills['call-ash-thralls']?.mpCost ?? 0))
    expect(cast(game, 'call-ash-thralls', 1)).toEqual({ ok: false, reason: 'on-cooldown' })

    const short = caller(26, ['call-ash-thralls', 'call-cinder-wisp', 'call-forge-wraith'])
    cast(short, 'call-forge-wraith')
    cast(short, 'call-cinder-wisp', 1)
    const mpBefore = short.snapshot().character?.mp
    expect(short.snapshot().companionSlots).toEqual({ used: 3, total: 5 })
    expect(cast(short, 'call-ash-thralls', 2)).toEqual({ ok: false, reason: 'companion-slots-full' })
    expect(short.snapshot().companions.map(companion => companion.kind)).toEqual(['forge-wraith', 'cinder-wisp'])
    expect(short.snapshot().character?.mp).toBe(mpBefore)
  })

  it('高階喚爐心幽魂：一隻佔 2 格、4 分鐘，冷卻長', () => {
    const game = caller(38, ['call-forge-wraith'])

    expect(cast(game, 'call-forge-wraith')).toEqual({ ok: true })
    expect(game.snapshot().companions).toMatchObject([{ kind: 'forge-wraith', slots: 2, remainingMs: 240_000 }])
    expect(skills['call-forge-wraith']?.cooldownMs).toBeGreaterThanOrEqual(120_000)
  })
})

describe('名額資料', () => {
  it('硬上限不小於任一職業的最大可能名額（最高一段的基本名額加職業加成加被動給的名額）', () => {
    const top = companionSlotRules.table.at(-1)?.slots ?? 0
    const passiveSlots = (classId: string) => (classes[classId]?.skills ?? []).reduce((total, { skillId }) => {
      const effect = skills[skillId]?.effect
      return total + (effect?.kind === 'passive' ? (effect.companionSlots ?? 0) : 0)
    }, 0)

    for (const [id, classDef] of Object.entries(classes)) expect(top + (classDef.companionSlotBonus ?? 0) + passiveSlots(id), id).toBeLessThanOrEqual(companionSlotRules.hardCap)
    expect(Object.fromEntries(Object.entries(classes).map(([id, classDef]) => [id, top + (classDef.companionSlotBonus ?? 0) + passiveSlots(id)]))).toMatchObject({ flamespeaker: 8, lampbearer: 7, warden: 5 })
  })
})
