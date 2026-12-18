import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { createGameWithInventory, createTestGame, testClasses, wardenPoints, noGear } from './test-support'

const map = parseMap(['.....'], { x: 0, y: 0 })

describe('建角與屬性', () => {
  it('建角前沒有角色', () => {
    expect(createTestGame(map).snapshot().character).toBeNull()
  })

  it('建角後讀出名稱、職業、等級、經驗、屬性、衍生數值，HP/MP 是滿的', () => {
    const game = createTestGame(map)

    const result = game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: wardenPoints })

    expect(result).toEqual({ ok: true })
    expect(game.snapshot().character).toEqual({
      name: '艾倫',
      classId: 'warden',
      gender: 'male',
      className: '守爐衛',
      level: 1,
      highestLevel: 1,
      exp: 0,
      unspentPoints: 0,
      essenceUsed: 0,
      hp: 110,
      mp: 34,
      attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 },
      satiety: 1000,
      satietyMax: 1000,
      satietyLow: false,
      reputation: 0,
      reputationTier: 'neutral',
      recoveryRecords: [],
      nextRecordId: 1,
      derived: { meleeDamage: 15, meleeHit: 21, rangedDamage: 10, rangedHit: 11, dodge: 10, defense: 6, hpMax: 110, hpRegen: 6, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 90 },
      essenceLimit: 5,
      reset: {
        base: { str: 8, dex: 8, con: 8, int: 8, spi: 8 },
        creationPoints: 12,
        creationCaps: { str: 18, dex: 16, con: 16, int: 16, spi: 10 },
        levelPoints: 0,
        essencePoints: 0,
        extraPoints: 0,
        attributeCap: 35,
      },
    })
  })

  it.each([
    [
      '偏力量：力量 18 跨過三個近戰門檻',
      { str: 10, dex: 0, con: 2, int: 0, spi: 0 },
      { meleeDamage: 17, meleeHit: 23, rangedDamage: 10, rangedHit: 11, dodge: 10, defense: 5, hpMax: 110, hpRegen: 5, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 110 },
    ],
    [
      '偏敏捷：敏捷 16 的遠程傷害、遠程命中與迴避',
      { str: 0, dex: 8, con: 4, int: 0, spi: 0 },
      { meleeDamage: 14, meleeHit: 20, rangedDamage: 12, rangedHit: 13, dodge: 13, defense: 6, hpMax: 110, hpRegen: 6, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 60 },
    ],
    [
      '偏體質：體質 16 的防禦與回 HP',
      { str: 0, dex: 4, con: 8, int: 0, spi: 0 },
      { meleeDamage: 14, meleeHit: 20, rangedDamage: 10, rangedHit: 11, dodge: 11, defense: 7, hpMax: 110, hpRegen: 6, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 60 },
    ],
    [
      '偏智力：智力 16 的魔法傷害',
      { str: 0, dex: 0, con: 2, int: 8, spi: 2 },
      { meleeDamage: 14, meleeHit: 20, rangedDamage: 10, rangedHit: 11, dodge: 10, defense: 5, hpMax: 110, hpRegen: 5, magicDamage: 3, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 60 },
    ],
  ])('%s：衍生數值', (_label, points, derived) => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points })

    expect(game.snapshot().character?.derived).toEqual(derived)
    expect(game.snapshot().character).toMatchObject({ level: 1, hp: derived.hpMax, mp: derived.mpMax })
  })

  it('門檻以下沒有加成、跨過門檻才 +1：力量 13 與 14 的近戰傷害差 1，14 與 15 相同', () => {
    const meleeDamageAt = (str: number) => {
      const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, { character: { attributes: { str, dex: 8, con: 8, int: 8, spi: 8 } } })
      return game.snapshot().character?.derived.meleeDamage
    }

    expect([13, 14, 15, 16].map(meleeDamageAt)).toEqual([14, 15, 15, 16])
  })

  it('HP/MP 上限隨等級成長，每級成長量看體質與精神目前的階段；同樣的等級與屬性永遠同樣的上限', () => {
    const at = (level: number, con: number, spi: number) => {
      const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, { character: { level, highestLevel: level, attributes: { str: 8, dex: 8, con, int: 8, spi } } })
      const { derived } = game.snapshot().character ?? { derived: undefined }
      return [derived?.hpMax, derived?.mpMax]
    }

    expect(at(3, 13, 13)).toEqual([130, 40])
    expect(at(3, 14, 14)).toEqual([134, 42])
    expect(at(3, 14, 14)).toEqual([134, 42])
    expect(at(1, 14, 14)).toEqual([110, 34])
  })

  it('精神的階梯加成：精神 18 時回 MP +2、魔法抗性 +3', () => {
    const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, { character: { attributes: { str: 8, dex: 8, con: 8, int: 8, spi: 18 } } })

    expect(game.snapshot().character?.derived).toMatchObject({ mpRegen: 6, magicResist: 3 })
  })


  it.each([
    ['空字串', ''],
    ['只有空白', '  \t '],
    ['超過 12 個字元', '一二三四五六七八九十甲乙丙'],
    ['超過 12 個字元（emoji 以一個字元計）', '😀'.repeat(13)],
    ['含控制字元', '艾\u0007倫'],
    ['含換行', '艾\n倫'],
    ['只有零寬空白（格式字元）', '\u200B'],
    ['含 RTL 反轉字元（格式字元）', '\u202Eabc'],
  ])('名稱%s時拒絕建角，角色維持不存在', (_label, name) => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'create-character', classId: 'warden', name, points: wardenPoints })).toEqual({ ok: false, reason: 'invalid-name' })
    expect(game.snapshot().character).toBeNull()
  })

  it.each([
    ['剛好 12 個中文字', '一二三四五六七八九十甲乙', '一二三四五六七八九十甲乙'],
    ['剛好 12 個 emoji', '😀'.repeat(12), '😀'.repeat(12)],
    ['1 個字元', '艾', '艾'],
    ['前後空白去掉後剛好 12 字', '  一二三四五六七八九十甲乙  ', '一二三四五六七八九十甲乙'],
    ['前後空白去掉', '  艾倫\t', '艾倫'],
  ])('名稱%s可建角，存下去掉前後空白的名稱', (_label, name, stored) => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'create-character', classId: 'warden', name, points: wardenPoints })).toEqual({ ok: true })
    expect(game.snapshot().character?.name).toBe(stored)
  })


  it.each([
    ['總和少 1 點', { str: 6, dex: 2, con: 3, int: 0, spi: 0 }, 'points-sum-mismatch'],
    ['總和多 1 點', { str: 6, dex: 2, con: 5, int: 0, spi: 0 }, 'points-sum-mismatch'],
    ['完全沒分配', { str: 0, dex: 0, con: 0, int: 0, spi: 0 }, 'points-sum-mismatch'],
    ['有負值（總和仍是 12）', { str: 13, dex: -1, con: 0, int: 0, spi: 0 }, 'invalid-points'],
    ['有小數（總和仍是 12）', { str: 6.5, dex: 5.5, con: 0, int: 0, spi: 0 }, 'invalid-points'],
    ['有 NaN', { str: Number.NaN, dex: 6, con: 6, int: 0, spi: 0 }, 'invalid-points'],
    ['單項分配後超過力量的建角上限 18', { str: 11, dex: 1, con: 0, int: 0, spi: 0 }, 'attribute-over-cap'],
    ['單項分配後超過預設的建角上限 16', { str: 3, dex: 9, con: 0, int: 0, spi: 0 }, 'attribute-over-cap'],
    ['單項分配後超過精神的個別上限 10', { str: 9, dex: 0, con: 0, int: 0, spi: 3 }, 'attribute-over-cap'],
  ] as const)('配點%s時拒絕建角，角色維持不存在', (_label, points, reason) => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points })).toEqual({ ok: false, reason })
    expect(game.snapshot().character).toBeNull()
  })

  it('單項分配後剛好在建角上限可以建角：力量 18、精神 10', () => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: { str: 10, dex: 0, con: 0, int: 0, spi: 2 } })).toEqual({ ok: true })
    expect(game.snapshot().character?.attributes).toEqual({ str: 18, dex: 8, con: 8, int: 8, spi: 10 })
  })

  it('建角點數與上限讀職業資料：換一份職業表，12 點變成 3 點、預設上限變成 9', () => {
    const tiny = { warden: { ...testClasses.warden!, creation: { points: 3, cap: 9, capOverrides: {} } } }
    const game = createTestGame(map, { classes: tiny })

    expect(game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: { str: 3, dex: 0, con: 0, int: 0, spi: 0 } })).toEqual({ ok: false, reason: 'attribute-over-cap' })
    expect(game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: { str: 1, dex: 1, con: 1, int: 0, spi: 0 } })).toEqual({ ok: true })
  })


  it('已建角後再建角被拒，原角色不變', () => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: wardenPoints })
    const before = game.snapshot().character

    const result = game.dispatch({ type: 'create-character', classId: 'warden', name: '別人', points: { str: 0, dex: 0, con: 0, int: 10, spi: 0 } })

    expect(result).toEqual({ ok: false, reason: 'character-exists' })
    expect(game.snapshot().character).toEqual(before)
  })


  it('建角前移動被拒，位置不變', () => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'move', to: { x: 4, y: 0 } })).toEqual({ ok: false, reason: 'no-character' })
    game.advance(1000)
    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0, destination: null })
  })

  it('建角後移動被接受', () => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: wardenPoints })

    expect(game.dispatch({ type: 'move', to: { x: 4, y: 0 } })).toEqual({ ok: true })
    game.advance(2000)
    expect(game.snapshot().player).toMatchObject({ x: 4, y: 0, destination: null })
  })


  it('建角前分配屬性點被拒', () => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: false, reason: 'no-character' })
  })

  it.each([
    ['沒有可用點數', { str: 1 }, 'insufficient-points'],
    ['一次分配多項，總和超過可用點數', { str: 1, dex: 1 }, 'insufficient-points'],
    ['值為 0', { str: 0 }, 'invalid-points'],
    ['值為負數', { str: -1 }, 'invalid-points'],
    ['值為小數', { str: 1.5 }, 'invalid-points'],
    ['值為 NaN', { str: Number.NaN }, 'invalid-points'],
    ['沒有指定任何屬性', {}, 'invalid-points'],
    ['其中一項無效', { str: 1, dex: -1 }, 'invalid-points'],
  ] as const)('分配屬性點：%s時拒絕，角色不變', (_label, points, reason) => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: wardenPoints })
    const before = game.snapshot().character

    expect(game.dispatch({ type: 'allocate-points', points })).toEqual({ ok: false, reason })
    expect(game.snapshot().character).toEqual(before)
  })


  it('角色快照每一層物件都是凍結的', () => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: wardenPoints })
    game.advance(100)

    const unfrozen: string[] = []
    const visit = (value: unknown, path: string) => {
      if (typeof value !== 'object' || value === null) return
      if (!Object.isFrozen(value)) unfrozen.push(path)
      for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`)
    }
    visit(game.snapshot(), 'snapshot')

    expect(unfrozen).toEqual([])
  })

  it('改快照裡的屬性與衍生數值，不會改到核心', () => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: wardenPoints })
    const { character } = game.snapshot()

    expect(() => {
      ;(character!.attributes as { str: number }).str = 99
    }).toThrow(TypeError)
    expect(() => {
      ;(character!.derived as { meleeDamage: number }).meleeDamage = 99
    }).toThrow(TypeError)

    expect(game.snapshot().character).toMatchObject({ attributes: { str: 14 }, derived: { meleeDamage: 15 } })
  })
})
