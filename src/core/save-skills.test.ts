import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSave, parseSaveText, serializeSave, type SaveData } from './save'
import { createGameWithCharacter, createGameWithInventory, noGear, singleMapWorld, saveGear, testClasses, testItems, testSkills, gearData } from './test-support'

const savedAt = new Date('2026-12-14T03:04:05.000Z')
const row = '..........'

/** 通過驗證的存檔；測試改單一欄位時由這裡複製出來。 */
function validSave(): SaveData {
  const save = createGameWithCharacter(parseMap([row], { x: 3, y: 0 })).save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

describe('已學技能存檔', () => {
  it('存檔裡快捷欄引用了還沒學會的技能，那格讀入時清成空格', () => {
    const save = { ...validSave(), hotbar: [{ kind: 'skill', skillId: 'guard' }, { kind: 'skill', skillId: 'rally' }, ...Array.from({ length: 14 }, () => null)] } satisfies SaveData

    const loaded = reload(save)

    expect(loaded.snapshot().hotbar.map(slot => (slot?.kind === 'skill' ? slot.skill.id : null))).toEqual([null, 'rally', ...Array.from({ length: 14 }, () => null)])
  })

  const bareMap = parseMap([row], { x: 0, y: 0 })
  const reload = (save: SaveData) => createGame({ world: singleMapWorld(bareMap), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })

  it('存出再讀入：用技能書學會的技能一起存，讀入後快捷欄放得上去', () => {
    const game = createGameWithInventory(bareMap, { gold: 0, pack: [{ itemId: 'guardBook', quantity: 1 }], ...noGear }, { character: { level: 3 } })
    game.dispatch({ type: 'use-item', itemId: 'guardBook' })

    const save = game.save(savedAt)
    expect(save?.learnedSkills).toEqual(['smash', 'rally', 'guard'])
    const parsed = parseSaveText(serializeSave(save as SaveData), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存出的存檔應該通過驗證')
    const loaded = reload(parsed.save)

    expect(loaded.snapshot().skills.map(skill => skill.id)).toEqual(['smash', 'rally', 'guard'])
    expect(loaded.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'guard' } })).toEqual({ ok: true })
  })

  it('資料表沒有的技能讀入時丟掉，重複的只留一個', () => {
    const save = { ...validSave(), learnedSkills: ['smash', 'gone', 'smash', 'constructor', 'guard'] } satisfies SaveData

    expect(reload(save).snapshot().skills.map(skill => skill.id)).toEqual(['smash', 'guard'])
  })

  it('學習清單欄位不合格的存檔被拒，並指出欄位', () => {
    const { learnedSkills: _, ...withoutLearned } = validSave()

    expect(parseSave(withoutLearned, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'learnedSkills' })
    expect(parseSave({ ...validSave(), learnedSkills: ['smash', 5] }, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'learnedSkills.1' })
  })
})
