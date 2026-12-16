import { describe, expect, it } from 'vitest'
import type { FormDef } from '../data/forms'
import { createGame, type Game } from './game'
import { parseMap, type NpcDef } from './map'
import { parseSave, parseSaveText, serializeSave, type SaveData } from './save'
import { summonSkills, testCompanionKinds, testCompanionRules, testHireEntries, testHireRules, testSlotRules, cast } from './test-companions'
import { formItems, formSkills, testForms, testFormRules, transform } from './test-forms'
import { createGameWithInventory, gameOptionsOf, noGear, saveGear, testClasses, type TestGameOptions } from './test-support'

const savedAt = new Date('2026-12-14T03:04:05.000Z')
const row = '.'.repeat(14)
const recruiter: NpcDef = { id: 'recruiter', role: 'recruiter', name: '招募官', at: { x: 0, y: 0 }, offers: ['blade', 'bow', 'veteran'] }
const hall = () => parseMap([row, row, row], { x: 0, y: 1 }, [], { npcs: [recruiter] })

/** 沒有任何來源（卷軸或技能）能進入的形態：存檔裡有它的紀錄不可能是合法的。 */
const orphan: FormDef = { name: '孤形', art: 'ash-wolf', modifiers: {}, weaponClasses: ['melee'], skillRule: { kind: 'keep' } }

const options: TestGameOptions = {
  companionKinds: testCompanionKinds,
  companionRules: testCompanionRules,
  companionSlotRules: testSlotRules,
  hireEntries: testHireEntries,
  hireRules: testHireRules,
  forms: { ...testForms, orphan },
  formRules: testFormRules,
  items: formItems,
  skills: { ...formSkills, ...summonSkills },
  learned: Object.keys(summonSkills),
}

const newGame = () => createGameWithInventory(hall(), { gold: 500, pack: [{ itemId: 'scrollOne', quantity: 2 }], ...noGear }, options)
const reload = (save: SaveData) => createGame({ ...gameOptionsOf(hall(), options), save })

function saved(game: Game): SaveData {
  const save = game.save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

/** 存成 JSON 文字、經 parseSaveText 讀回，再建遊戲：與玩家重新開啟頁面同一條路。 */
function roundTrip(game: Game): Game {
  const parsed = parseSaveText(serializeSave(saved(game)), testClasses, saveGear)
  if (!parsed.ok) throw new Error('存出的存檔應該通過驗證')
  return reload(parsed.save)
}

/** 在新遊戲的存檔上改幾個欄位，經 parseSave 驗證後載入。 */
function loadWith(changes: Record<string, unknown>): Game {
  const parsed = parseSave({ ...saved(newGame()), ...changes }, testClasses, saveGear)
  if (!parsed.ok) throw new Error(`存檔應該通過驗證：${parsed.reason} ${parsed.detail ?? ''}`)
  return reload(parsed.save)
}

const rejection = (changes: Record<string, unknown>) => parseSave({ ...saved(newGame()), ...changes }, testClasses, saveGear)
const blade = { kind: 'sellsword', power: 1, hp: 40, remainingMs: 50_000 }
const hiredGame = () => {
  const game = newGame()
  game.dispatch({ type: 'hire', entryId: 'blade' })
  game.advance(10_000)
  return game
}

describe('傭兵的存檔', () => {
  it('存出：只有雇用來源的種類、強度、目前 HP 與剩餘契約毫秒；沒有同伴時是空清單', () => {
    expect(saved(newGame()).companions).toEqual([])
    expect(saved(hiredGame()).companions).toEqual([blade])
  })

  it('存出再讀入：傭兵生成在玩家旁，種類、HP 與剩餘契約都在，契約時間接在新遊戲的時鐘上，載入不發事件', () => {
    const loaded = roundTrip(hiredGame())

    expect(loaded.snapshot().companions).toMatchObject([{ id: 1, kind: 'sellsword', name: '傭劍', hireId: 'blade', x: 1, y: 1, hp: 40, maxHp: 40, mode: 'follow', pending: false, remainingMs: 50_000, slots: 1 }])
    expect(loaded.snapshot().companionSlots).toEqual({ used: 1, total: 2 })
    expect(loaded.drainEvents()).toEqual([])
    expect(loaded.save(savedAt)?.companions).toEqual([blade])

    loaded.advance(49_999)
    expect(loaded.snapshot().companions).toHaveLength(1)
    loaded.advance(1)
    expect(loaded.snapshot().companions).toHaveLength(0)
    expect(loaded.drainEvents().map(event => event.type)).toContain('companion-expired')
  })

  it('召喚物不存：同時有傭兵與召喚物時只存傭兵，載入後召喚物不在', () => {
    const game = hiredGame()
    expect(cast(game, 'conjure')).toEqual({ ok: true })
    expect(game.snapshot().companions.map(companion => companion.kind)).toEqual(['sellsword', 'guard'])

    expect(saved(game).companions).toEqual([blade])
    expect(roundTrip(game).snapshot().companions.map(companion => companion.kind)).toEqual(['sellsword'])
  })

  it('載入時不重驗等級：最低等級 5 的老兵在 1 級存檔也照常載入', () => {
    const loaded = loadWith({ companions: [{ kind: 'veteran', power: 2, hp: 90, remainingMs: 100_000 }] })

    expect(loaded.snapshot().character?.level).toBe(1)
    expect(loaded.snapshot().companions).toMatchObject([{ kind: 'veteran', hireId: 'veteran', hp: 90, maxHp: 92, remainingMs: 100_000 }])
  })

  it('資料表沒有的種類、或沒有雇用條目的種類（召喚物）：該筆丟掉，其餘照常載入', () => {
    const loaded = loadWith({ companions: [{ kind: 'ghost', power: 1, hp: 5, remainingMs: 1000 }] })
    expect(loaded.snapshot().companions).toEqual([])
    expect(loadWith({ companions: [{ kind: 'guard', power: 1, hp: 5, remainingMs: 1000 }] }).snapshot().companions).toEqual([])
    expect(loaded.snapshot().character?.name).toBe('艾倫')
  })

  it('HP 夾在 1 到有效最大值之間，剩餘毫秒不超過整份契約', () => {
    const loaded = loadWith({ companions: [{ kind: 'sellsword', power: 1, hp: 999, remainingMs: 9_000_000 }] })
    expect(loaded.snapshot().companions).toMatchObject([{ hp: 40, maxHp: 40, remainingMs: 60_000 }])

    const wounded = loadWith({ companions: [{ kind: 'sellsword', power: 1, hp: 7, remainingMs: 1 }] })
    expect(wounded.snapshot().companions).toMatchObject([{ hp: 7, remainingMs: 1 }])
  })

  it('強度參數決定最大 HP：強度 3 的傭劍最大 HP 是 38 + 2 × 3', () => {
    expect(loadWith({ companions: [{ kind: 'sellsword', power: 3, hp: 44, remainingMs: 1000 }] }).snapshot().companions).toMatchObject([{ hp: 44, maxHp: 44 }])
  })

  it('HP、強度或剩餘毫秒不合格整份存檔被拒，並指出欄位', () => {
    const reject = (changed: Record<string, unknown>) => rejection({ companions: [{ ...blade, ...changed }] })

    expect(reject({ hp: 0 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'companions.0.hp' })
    expect(reject({ remainingMs: 0 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'companions.0.remainingMs' })
    expect(reject({ remainingMs: 1.5 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'companions.0.remainingMs' })
    expect(reject({ power: -1 })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'companions.0.power' })
    expect(reject({ kind: undefined })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'companions.0.kind' })
    expect(rejection({ companions: undefined })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'companions' })
  })

  it('傭兵數超過資料硬上限（1）整筆拒絕，剛好等於上限通過', () => {
    expect(rejection({ companions: [blade] }).ok).toBe(true)
    expect(rejection({ companions: [blade, { ...blade, kind: 'bowhand' }] })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'companions' })
  })
})

describe('形態的存檔', () => {
  const runnerGame = () => {
    const game = newGame()
    expect(transform(game, 'scrollOne', 'runner')).toEqual({ ok: true })
    game.advance(20_000)
    return game
  }

  it('存出：沒有形態是 null；有形態是形態 id 與剩餘毫秒', () => {
    expect(saved(newGame()).form).toBeNull()
    expect(saved(runnerGame()).form).toEqual({ formId: 'runner', remainingMs: 40_000 })
  })

  it('存出再讀入：形態、剩餘時間與帶來的衍生數值和存出時相同，載入不發事件，時間到照常解除', () => {
    const game = runnerGame()
    const loaded = roundTrip(game)

    expect(loaded.snapshot().form).toEqual(game.snapshot().form)
    expect(loaded.snapshot().form).toMatchObject({ id: 'runner', remainingMs: 40_000 })
    expect(loaded.snapshot().character?.derived).toEqual(game.snapshot().character?.derived)
    expect(loaded.snapshot().character?.derived).toMatchObject({ hpMax: 150, moveSpeed: 120 })
    expect(loaded.drainEvents()).toEqual([])

    loaded.advance(40_000)
    expect(loaded.snapshot().form).toBeNull()
    expect(loaded.drainEvents().filter(event => event.type === 'form-changed')).toEqual([{ type: 'form-changed', formId: null, name: null }])
    expect(loaded.snapshot().character?.derived).toMatchObject({ hpMax: 110, moveSpeed: 100 })
  })

  it('職業技能進入的覺醒形態也存：剩餘時間夾在技能給的持續時間內', () => {
    const loaded = loadWith({ form: { formId: 'awakened', remainingMs: 9_999_999 } })

    expect(loaded.snapshot().form).toMatchObject({ id: 'awakened', skillRule: 'keep', remainingMs: 30_000 })
  })

  it('剩餘毫秒夾在這個形態可能的最大持續時間內（卷軸 60 秒）', () => {
    expect(loadWith({ form: { formId: 'beast', remainingMs: 9_999_999 } }).snapshot().form).toMatchObject({ id: 'beast', remainingMs: 60_000 })
    expect(loadWith({ form: { formId: 'beast', remainingMs: 1 } }).snapshot().form).toMatchObject({ id: 'beast', remainingMs: 1 })
  })

  it('資料表沒有的形態、或沒有任何卷軸與技能進得去的形態丟掉，其餘照常載入', () => {
    expect(loadWith({ form: { formId: 'ghost', remainingMs: 1000 } }).snapshot().form).toBeNull()
    expect(loadWith({ form: { formId: 'orphan', remainingMs: 1000 } }).snapshot().form).toBeNull()
  })

  it('剩餘毫秒不是正整數整份拒絕，並指出欄位', () => {
    expect(rejection({ form: { formId: 'runner', remainingMs: 0 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'form.remainingMs' })
    expect(rejection({ form: { formId: 'runner', remainingMs: 2.5 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'form.remainingMs' })
    expect(rejection({ form: { remainingMs: 1000 } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'form.formId' })
    expect(rejection({ form: undefined })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'form' })
  })

  it('形態加最大 HP 時，存檔的 HP 可以高過未變身的上限；形態被丟掉時 HP 夾回實際上限；沒有形態超過上限仍被拒', () => {
    const base = saved(newGame()).character
    const full = { ...base, hp: 150 }

    expect(loadWith({ character: full, form: { formId: 'runner', remainingMs: 1000 } }).snapshot().character).toMatchObject({ hp: 150, derived: { hpMax: 150 } })
    expect(loadWith({ character: full, form: { formId: 'ghost', remainingMs: 1000 } }).snapshot().character).toMatchObject({ hp: 110, derived: { hpMax: 110 } })
    expect(rejection({ character: full })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.hp' })
  })
})

describe('快捷欄 16 格', () => {
  const slot = (index: number) => (game: Game) => game.dispatch({ type: 'set-hotbar', slot: index, entry: { kind: 'skill', skillId: 'smash' } })

  it('新遊戲的快捷欄 16 格全空，存檔與快照都是 16 格', () => {
    const game = newGame()

    expect(saved(game).hotbar).toEqual(Array.from({ length: 16 }, () => null))
    expect(game.snapshot().hotbar).toHaveLength(16)
  })

  it('第 16 格（slot 15）可設定、存出再讀入保留；slot 16 不存在', () => {
    const game = newGame()

    expect(slot(15)(game)).toEqual({ ok: true })
    expect(slot(16)(game)).toEqual({ ok: false, reason: 'invalid-slot' })
    expect(saved(game).hotbar[15]).toEqual({ kind: 'skill', skillId: 'smash' })
    expect(roundTrip(game).snapshot().hotbar[15]).toMatchObject({ kind: 'skill', skill: { id: 'smash' } })
  })

  it('格數不是 16 整份拒絕：8 格與 17 格都被拒，16 格通過', () => {
    const { hotbar } = saved(newGame())

    expect(rejection({ hotbar: hotbar.slice(0, 8) })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar' })
    expect(rejection({ hotbar: [...hotbar, null] })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'hotbar' })
    expect(rejection({ hotbar }).ok).toBe(true)
  })
})

describe('舊版存檔', () => {
  it('版本 7 的字面樣本（沒有同伴、形態、16 格快捷欄）被拒為 unsupported-version，不遷移', () => {
    const version7 = '{"version": 7, "savedAt": "2026-12-14T00:00:00.000Z", "hotbar": [null, null, null, null, null, null, null, null], "rates": {"exp": 1, "gold": 1, "drop": 1}}'

    expect(parseSaveText(version7, testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
  })
})
