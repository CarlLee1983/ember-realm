import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSave, parseSaveText, serializeSave, type SaveData } from './save'
import { createGameWithCharacter, createGameWithInventory, singleMapWorld, saveGear, testClasses, testItems, testSkills, gearData, noGear } from './test-support'

const savedAt = new Date('2026-12-14T03:04:05.000Z')
const row = '..........'

function validSave(): SaveData {
  const save = createGameWithCharacter(parseMap([row], { x: 3, y: 0 })).save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

describe('成長狀態的往返', () => {
  it('五項屬性、職業 id、已用精華數與未分配點數存出再經 JSON 文字讀入後不變', () => {
    const map = parseMap([row], { x: 0, y: 0 })
    const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, { character: { level: 31, highestLevel: 31, unspentPoints: 4, essenceUsed: 3, attributes: { str: 20, dex: 9, con: 14, int: 8, spi: 18 } } })

    const saved = game.save(savedAt)
    const parsed = parseSaveText(serializeSave(saved as SaveData), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

    expect(saved?.character).toMatchObject({ classId: 'warden', essenceUsed: 3, unspentPoints: 4, attributes: { str: 20, dex: 9, con: 14, int: 8, spi: 18 } })
    expect(loaded.snapshot().character).toEqual(game.snapshot().character)
    expect(loaded.snapshot().character).toMatchObject({ className: '守爐衛', essenceUsed: 3, derived: { mpRegen: 6, magicResist: 3 } })
    expect(loaded.save(savedAt)).toEqual(saved)
  })
})

describe('成長狀態的讀入驗證', () => {
  const rejects = (raw: unknown) => parseSave(raw, testClasses, saveGear)

  it('舊版（版本 1）的存檔樣本整份被拒為 unsupported-version，不嘗試遷移', () => {
    const legacy = {
      version: 1,
      savedAt: '2026-12-01T08:00:00.000Z',
      character: { name: '阿水', level: 3, highestLevel: 3, exp: 7, unspentPoints: 2, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8 } },
      player: { mapId: 'field', x: 11, y: 1 },
      inventory: { gold: 12, pack: [{ itemId: 'ash-shell', quantity: 3 }], ...noGear },
      storage: [],
      hotbar: [null, null, null, null, null, null, null, null],
      groundItems: [],
      casualMode: false,
      muted: false,
      rates: { exp: 1, gold: 1, drop: 1 },
    }

    expect(parseSaveText(JSON.stringify(legacy), testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
  })

  it('HP/MP 上限依職業與屬性算出：體質 14 的 2 級角色上限 122（每級成長 12），123 被拒、122 通過', () => {
    const { character } = validSave()
    const level2 = { ...character, level: 2, highestLevel: 2, attributes: { ...character.attributes, con: 14 } }

    expect(rejects({ ...validSave(), character: { ...level2, hp: 122 } })).toMatchObject({ ok: true })
    expect(rejects({ ...validSave(), character: { ...level2, hp: 123 } })).toMatchObject({ ok: false, detail: 'character.hp' })
  })

  it('職業 id 不在職業資料表裡整筆被拒；屬性超過硬上限 35、缺精神、已用精華超過上限或不是非負整數也被拒', () => {
    const { character } = validSave()
    const withCharacter = (changed: object) => rejects({ ...validSave(), character: { ...character, ...changed } })

    expect(withCharacter({ classId: 'ranger' })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.classId' })
    expect(withCharacter({ classId: 'constructor' })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.classId' })
    expect(withCharacter({ attributes: { ...character.attributes, str: 36 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.attributes.str' })
    expect(withCharacter({ attributes: { ...character.attributes, str: 35 } })).toMatchObject({ ok: true })
    expect(withCharacter({ attributes: { str: 14, dex: 10, con: 12, int: 8 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.attributes.spi' })
    expect(withCharacter({ essenceUsed: 6 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.essenceUsed' })
    expect(withCharacter({ essenceUsed: 5 })).toMatchObject({ ok: true })
    expect(withCharacter({ essenceUsed: -1 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.essenceUsed' })
    expect(withCharacter({ essenceUsed: 1.5 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.essenceUsed' })
    const { essenceUsed: _, ...withoutEssence } = character
    expect(rejects({ ...validSave(), character: withoutEssence })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.essenceUsed' })
  })
})
