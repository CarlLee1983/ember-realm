import { describe, expect, it } from 'vitest'
import { createGame } from '../core/game'
import { parseMap } from '../core/map'
import { mulberry32 } from '../core/random'
import { saveVersion, serializeSave, type SaveData } from '../core/save'
import { collectUntil, createGameWithCharacter, createTestGame, monsterKind, scriptedRandom, singleMapWorld, testItems, testSkills, saveGear, testClasses, gearData } from '../core/test-support'
import { experienceCurve } from '../core/experience'
import { createAutosave } from './autosave'
import { corruptBackupKey, createSaveStore, legacyBackupKey, saveStorageKey, type StorageLike } from './save-store'

const [toLevel2] = experienceCurve
const row = '..........'
const bareMap = parseMap([row], { x: 0, y: 0 })
const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])

/** 記憶體版儲存空間，並記錄寫入次數。 */
function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial))
  const writes: string[] = []
  const storage: StorageLike = {
    getItem: key => items.get(key) ?? null,
    setItem(key, value) {
      writes.push(key)
      items.set(key, value)
    },
  }
  return { storage, items, writes }
}

function savedGame(overrides: { hp?: number; level?: number; highestLevel?: number } = {}): SaveData {
  const save = createGameWithCharacter(bareMap).save(new Date('2026-12-14T01:00:00.000Z'))
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return { ...save, character: { ...save.character, ...overrides } }
}

describe('存檔儲存', () => {
  it('沒有存檔時回報 empty；寫入後讀回同一份存檔', () => {
    const { storage, items } = memoryStorage()
    const store = createSaveStore(storage, testClasses, saveGear)
    expect(store.load()).toEqual({ status: 'empty' })

    const save = savedGame()
    store.write(save)

    expect(store.load()).toEqual({ status: 'found', save })
    expect(items.get(saveStorageKey)).toBe(serializeSave(save))
  })

  it('儲存空間裡的存檔損壞：回報 rejected 與原因，內容不被改動', () => {
    const { storage, items, writes } = memoryStorage({ [saveStorageKey]: '{壞掉' })

    expect(createSaveStore(storage, testClasses, saveGear).load()).toEqual({ status: 'rejected', reason: 'not-json' })
    expect(items.get(saveStorageKey)).toBe('{壞掉')
    expect(writes).toEqual([])
  })

  it('備份損壞的存檔：原文複製到備份欄位，主存檔不動；沒有存檔時不寫任何東西', () => {
    const corruptText = JSON.stringify({ version: saveVersion, 亂寫: true })
    const corrupted = memoryStorage({ [saveStorageKey]: corruptText })
    const store = createSaveStore(corrupted.storage, testClasses, saveGear)
    expect(store.load()).toEqual({ status: 'rejected', reason: 'invalid-structure', detail: 'savedAt' })

    expect(store.backUpRaw('invalid-structure')).toBe('copied')

    expect(corrupted.items.get(corruptBackupKey)).toBe(corruptText)
    expect(corrupted.items.get(saveStorageKey)).toBe(corruptText)
    expect(corrupted.items.has(legacyBackupKey)).toBe(false)

    const empty = memoryStorage()
    createSaveStore(empty.storage, testClasses, saveGear).backUpRaw('not-json')
    expect(empty.writes).toEqual([])
  })

  it('備份之後自動存檔寫新的主存檔：備份欄位仍是舊的原文', () => {
    const { storage, items } = memoryStorage({ [saveStorageKey]: '壞掉' })
    const store = createSaveStore(storage, testClasses, saveGear)
    store.backUpRaw('not-json')

    createAutosave(createGameWithCharacter(bareMap), store, () => new Date('2026-12-14T02:00:00.000Z')).persist()

    expect(items.get(corruptBackupKey)).toBe('壞掉')
    expect(store.load()).toMatchObject({ status: 'found', save: { character: { name: '艾倫' } } })
  })

  it('匯入損壞或版本不符的檔案：被拒並回報原因，現有存檔原封不動', () => {
    const existing = serializeSave(savedGame())
    const { storage, items, writes } = memoryStorage({ [saveStorageKey]: existing })
    const store = createSaveStore(storage, testClasses, saveGear)

    expect(store.importText('這不是 JSON')).toEqual({ ok: false, reason: 'not-json' })
    expect(store.importText(JSON.stringify({ ...savedGame(), version: 1 }))).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(store.importText(JSON.stringify(savedGame({ hp: 9999 })))).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.hp' })

    expect(items.get(saveStorageKey)).toBe(existing)
    expect(writes).toEqual([])
  })

  it('匯入有效的檔案：覆蓋現有存檔，之後讀得到新的', () => {
    const { storage } = memoryStorage({ [saveStorageKey]: serializeSave(savedGame()) })
    const store = createSaveStore(storage, testClasses, saveGear)
    const imported = savedGame({ level: 3, highestLevel: 3, hp: 100 })

    expect(store.importText(JSON.stringify(imported))).toEqual({ ok: true, save: imported })

    expect(store.load()).toEqual({ status: 'found', save: imported })
  })
})

describe('舊版存檔的保留', () => {
  const legacyV1 = '{"version": 1, "character": {"name": "阿水", "attributes": {"str": 14, "dex": 10, "con": 12, "int": 8}}}'

  it('版本 1 的存檔被拒為 unsupported-version，原文複製到保留位置、主存檔不動，不寫損壞備份', () => {
    const { storage, items } = memoryStorage({ [saveStorageKey]: legacyV1 })
    const store = createSaveStore(storage, testClasses, saveGear)
    expect(store.load()).toEqual({ status: 'rejected', reason: 'unsupported-version' })

    expect(store.backUpRaw('unsupported-version')).toBe('copied')

    expect(items.get(legacyBackupKey)).toBe(legacyV1)
    expect(items.get(saveStorageKey)).toBe(legacyV1)
    expect(items.has(corruptBackupKey)).toBe(false)
    expect(store.legacyText()).toBe(legacyV1)
  })

  it('保留位置已有一份且與主存檔原文相同（同一份舊檔重複啟動）：照常回報已保留，不要求確認', () => {
    const { storage, items } = memoryStorage({ [saveStorageKey]: legacyV1, [legacyBackupKey]: legacyV1 })
    const store = createSaveStore(storage, testClasses, saveGear)

    expect(store.backUpRaw('unsupported-version')).toBe('copied')
    expect(items.get(legacyBackupKey)).toBe(legacyV1)
  })

  it('保留位置已有一份：不覆蓋、回報要確認；玩家確認後才用主存檔的原文取代', () => {
    const earlier = '{"version": 1, "第一份": true}'
    const { storage, items } = memoryStorage({ [saveStorageKey]: legacyV1, [legacyBackupKey]: earlier })
    const store = createSaveStore(storage, testClasses, saveGear)

    expect(store.backUpRaw('unsupported-version')).toBe('needs-confirmation')
    expect(items.get(legacyBackupKey)).toBe(earlier)

    store.replaceLegacy()

    expect(items.get(legacyBackupKey)).toBe(legacyV1)
  })

  it('版本 2 的字面樣本（裝備只有武器與防具兩欄）同樣被拒、原文保留，主存檔不動', () => {
    const legacyV2 = '{"version": 2, "inventory": {"gold": 0, "pack": [], "equipment": {"weapon": null, "armor": null}}}'
    const { storage, items } = memoryStorage({ [saveStorageKey]: legacyV2 })
    const store = createSaveStore(storage, testClasses, saveGear)
    expect(store.load()).toEqual({ status: 'rejected', reason: 'unsupported-version' })

    expect(store.backUpRaw('unsupported-version')).toBe('copied')

    expect(items.get(legacyBackupKey)).toBe(legacyV2)
    expect(items.get(saveStorageKey)).toBe(legacyV2)
  })

  it('版本 3 的字面樣本（身上欄位是道具 id 字串）被拒、原文保留；保留位置已有另一份時要玩家確認才取代', () => {
    const legacyV3 = '{"version": 3, "inventory": {"gold": 0, "pack": [{"itemId": "sword", "quantity": 1}], "equipment": {"weapon": ["sword"], "ring": [null, null]}, "ammo": null}}'
    const earlier = '{"version": 1, "第一份": true}'
    const { storage, items } = memoryStorage({ [saveStorageKey]: legacyV3 })
    const store = createSaveStore(storage, testClasses, saveGear)
    expect(store.load()).toEqual({ status: 'rejected', reason: 'unsupported-version' })

    expect(store.backUpRaw('unsupported-version')).toBe('copied')

    expect(items.get(legacyBackupKey)).toBe(legacyV3)
    expect(items.get(saveStorageKey)).toBe(legacyV3)
    const conflict = memoryStorage({ [saveStorageKey]: legacyV3, [legacyBackupKey]: earlier })
    const other = createSaveStore(conflict.storage, testClasses, saveGear)
    expect(other.backUpRaw('unsupported-version')).toBe('needs-confirmation')
    expect(conflict.items.get(legacyBackupKey)).toBe(earlier)
  })

  it('版本 7 的存檔（沒有同伴與形態、快捷欄 8 格）被拒、原文保留，主存檔不動', () => {
    const { companions: _companions, form: _form, hotbar, ...rest } = savedGame()
    const legacyV7 = JSON.stringify({ ...rest, version: 7, hotbar: hotbar.slice(0, 8) })
    const { storage, items } = memoryStorage({ [saveStorageKey]: legacyV7 })
    const store = createSaveStore(storage, testClasses, saveGear)
    expect(store.load()).toEqual({ status: 'rejected', reason: 'unsupported-version' })

    expect(store.backUpRaw('unsupported-version')).toBe('copied')

    expect(items.get(legacyBackupKey)).toBe(legacyV7)
    expect(items.get(saveStorageKey)).toBe(legacyV7)
    expect(items.has(corruptBackupKey)).toBe(false)
  })

  it('沒有舊版存檔時 legacyText 是 null', () => {
    expect(createSaveStore(memoryStorage().storage, testClasses, saveGear).legacyText()).toBeNull()
  })
})

describe('匯入之後、重新載入之前', () => {
  it('匯入成功後自動存檔再怎麼寫都不會蓋掉匯入的存檔', () => {
    const { storage, writes } = memoryStorage({ [saveStorageKey]: serializeSave(savedGame()) })
    const store = createSaveStore(storage, testClasses, saveGear)
    const autosave = createAutosave(createGameWithCharacter(bareMap), store, () => new Date('2026-12-14T03:00:00.000Z'))
    const imported = savedGame({ level: 3, highestLevel: 3, hp: 100 })

    expect(store.importText(JSON.stringify(imported))).toEqual({ ok: true, save: imported })
    autosave.persist()
    autosave.game.dispatch({ type: 'set-muted', muted: true })
    autosave.game.drainEvents()

    expect(store.load()).toEqual({ status: 'found', save: imported })
    expect(writes).toEqual([saveStorageKey])
  })

  it('匯入被拒時存檔照常寫入：只有成功匯入才停寫', () => {
    const { storage } = memoryStorage()
    const store = createSaveStore(storage, testClasses, saveGear)
    const autosave = createAutosave(createGameWithCharacter(bareMap), store, () => new Date('2026-12-14T03:00:00.000Z'))

    expect(store.importText('這不是 JSON')).toEqual({ ok: false, reason: 'not-json' })
    autosave.persist()

    expect(store.load()).toMatchObject({ status: 'found', save: { savedAt: '2026-12-14T03:00:00.000Z' } })
  })
})

describe('自動存檔', () => {
  const clock = () => new Date('2026-12-14T02:00:00.000Z')

  function fight(exp: number) {
    return createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind({ exp, attack: 20, attackIntervalMs: 500 }) }, random: scriptedRandom(0.5, 0.5) })
  }

  it('讀到升級的 save-due 才寫入，寫入的是升級後的狀態與當下時鐘，事件照常交還', () => {
    const { storage, items } = memoryStorage()
    const autosave = createAutosave(fight(toLevel2 + 5), createSaveStore(storage, testClasses, saveGear), clock)

    autosave.game.dispatch({ type: 'attack', monsterId: 1 })
    const events = collectUntil(autosave.game, events => events.some(event => event.type === 'save-due'))

    expect(events.some(event => event.type === 'level-up')).toBe(true)
    const stored = createSaveStore(storage, testClasses, saveGear).load()
    expect(stored).toMatchObject({ status: 'found', save: { savedAt: '2026-12-14T02:00:00.000Z', character: { level: 2, exp: 5, unspentPoints: 0 } } })
    expect(items.size).toBe(1)
  })

  it('沒升級的擊殺不寫入', () => {
    const { storage, writes } = memoryStorage()
    const autosave = createAutosave(fight(toLevel2 - 1), createSaveStore(storage, testClasses, saveGear), clock)

    autosave.game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(autosave.game, events => events.some(event => event.type === 'killed'))

    expect(writes).toEqual([])
  })

  it('persist 立即寫入目前狀態；建角前什麼都不寫', () => {
    const empty = memoryStorage()
    createAutosave(createTestGame(bareMap), createSaveStore(empty.storage, testClasses, saveGear), clock).persist()
    expect(empty.writes).toEqual([])

    const { storage } = memoryStorage()
    createAutosave(createGameWithCharacter(bareMap), createSaveStore(storage, testClasses, saveGear), clock).persist()
    expect(createSaveStore(storage, testClasses, saveGear).load()).toMatchObject({ status: 'found', save: { savedAt: '2026-12-14T02:00:00.000Z', character: { name: '艾倫' } } })
  })

  it('存下的檔案可以讀回成一局新遊戲，等級與經驗相同', () => {
    const { storage } = memoryStorage()
    const autosave = createAutosave(fight(toLevel2 + 5), createSaveStore(storage, testClasses, saveGear), clock)
    autosave.game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(autosave.game, events => events.some(event => event.type === 'save-due'))

    const stored = createSaveStore(storage, testClasses, saveGear).load()
    if (stored.status !== 'found') throw new Error('應該已有存檔')
    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: { dummy: monsterKind() }, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: stored.save })

    expect(loaded.snapshot().character).toMatchObject({ level: 2, exp: 5 })
  })
})
