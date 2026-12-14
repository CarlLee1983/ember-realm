import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { createTestGame, swordsmanPoints } from './test-support'

const map = parseMap(['.....'], { x: 0, y: 0 })

describe('建角與屬性', () => {
  it('建角前沒有角色', () => {
    expect(createTestGame(map).snapshot().character).toBeNull()
  })

  it('建角後讀出名稱、等級、經驗、屬性、衍生數值，HP/MP 是滿的', () => {
    const game = createTestGame(map)

    const result = game.dispatch({ type: 'create-character', name: '艾倫', points: swordsmanPoints })

    expect(result).toEqual({ ok: true })
    expect(game.snapshot().character).toEqual({
      name: '艾倫',
      level: 1,
      highestLevel: 1,
      exp: 0,
      unspentPoints: 0,
      hp: 110,
      mp: 34,
      attributes: { str: 14, dex: 10, con: 12, int: 8 },
      derived: { attack: 15, defense: 6, hit: 21, dodge: 10, hpMax: 110, mpMax: 34, carryCapacity: 90 },
    })
  })

  it.each([
    ['偏敏捷', { str: 0, dex: 10, con: 0, int: 2 }, { attack: 9, defense: 4, hit: 37, dodge: 18, hpMax: 90, mpMax: 40, carryCapacity: 60 }],
    ['體質為奇數時防禦向下取整', { str: 4, dex: 3, con: 5, int: 0 }, { attack: 13, defense: 6, hit: 23, dodge: 11, hpMax: 115, mpMax: 34, carryCapacity: 80 }],
    ['偏智力', { str: 0, dex: 0, con: 2, int: 10 }, { attack: 9, defense: 5, hit: 17, dodge: 8, hpMax: 100, mpMax: 64, carryCapacity: 60 }],
  ])('%s：衍生數值', (_label, points, derived) => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', name: '艾倫', points })

    expect(game.snapshot().character?.derived).toEqual(derived)
    expect(game.snapshot().character).toMatchObject({ level: 1, hp: derived.hpMax, mp: derived.mpMax })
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

    expect(game.dispatch({ type: 'create-character', name, points: swordsmanPoints })).toEqual({ ok: false, reason: 'invalid-name' })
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

    expect(game.dispatch({ type: 'create-character', name, points: swordsmanPoints })).toEqual({ ok: true })
    expect(game.snapshot().character?.name).toBe(stored)
  })


  it.each([
    ['總和少 1 點', { str: 6, dex: 2, con: 3, int: 0 }, 'points-sum-mismatch'],
    ['總和多 1 點', { str: 6, dex: 2, con: 5, int: 0 }, 'points-sum-mismatch'],
    ['完全沒分配', { str: 0, dex: 0, con: 0, int: 0 }, 'points-sum-mismatch'],
    ['有負值（總和仍是 12）', { str: 13, dex: -1, con: 0, int: 0 }, 'invalid-points'],
    ['有小數（總和仍是 12）', { str: 6.5, dex: 5.5, con: 0, int: 0 }, 'invalid-points'],
    ['有 NaN', { str: Number.NaN, dex: 6, con: 6, int: 0 }, 'invalid-points'],
    ['單項分配後超過 18', { str: 11, dex: 1, con: 0, int: 0 }, 'attribute-over-cap'],
  ] as const)('配點%s時拒絕建角，角色維持不存在', (_label, points, reason) => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'create-character', name: '艾倫', points })).toEqual({ ok: false, reason })
    expect(game.snapshot().character).toBeNull()
  })

  it('單項分配後剛好 18 可以建角', () => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'create-character', name: '艾倫', points: { str: 10, dex: 2, con: 0, int: 0 } })).toEqual({ ok: true })
    expect(game.snapshot().character?.attributes).toEqual({ str: 18, dex: 10, con: 8, int: 8 })
  })


  it('已建角後再建角被拒，原角色不變', () => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', name: '艾倫', points: swordsmanPoints })
    const before = game.snapshot().character

    const result = game.dispatch({ type: 'create-character', name: '別人', points: { str: 0, dex: 0, con: 0, int: 10 } })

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
    game.dispatch({ type: 'create-character', name: '艾倫', points: swordsmanPoints })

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
    game.dispatch({ type: 'create-character', name: '艾倫', points: swordsmanPoints })
    const before = game.snapshot().character

    expect(game.dispatch({ type: 'allocate-points', points })).toEqual({ ok: false, reason })
    expect(game.snapshot().character).toEqual(before)
  })


  it('角色快照每一層物件都是凍結的', () => {
    const game = createTestGame(map)
    game.dispatch({ type: 'create-character', name: '艾倫', points: swordsmanPoints })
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
    game.dispatch({ type: 'create-character', name: '艾倫', points: swordsmanPoints })
    const { character } = game.snapshot()

    expect(() => {
      ;(character!.attributes as { str: number }).str = 99
    }).toThrow(TypeError)
    expect(() => {
      ;(character!.derived as { attack: number }).attack = 99
    }).toThrow(TypeError)

    expect(game.snapshot().character).toMatchObject({ attributes: { str: 14 }, derived: { attack: 15 } })
  })
})
