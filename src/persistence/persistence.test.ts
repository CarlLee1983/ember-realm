import { describe, expect, it } from 'vitest'
import { createGame } from '../core/game'
import { parseMap } from '../core/map'
import { mulberry32 } from '../core/random'
import { serializeSave, type SaveData } from '../core/save'
import { collectUntil, createGameWithCharacter, createTestGame, monsterKind, scriptedRandom, singleMapWorld, testItems, testSkills } from '../core/test-support'
import { experienceCurve } from '../data/character'
import { createAutosave } from './autosave'
import { corruptBackupKey, createSaveStore, saveStorageKey, type StorageLike } from './save-store'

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
    const store = createSaveStore(storage)
    expect(store.load()).toEqual({ status: 'empty' })

    const save = savedGame()
    store.write(save)

    expect(store.load()).toEqual({ status: 'found', save })
    expect(items.get(saveStorageKey)).toBe(serializeSave(save))
  })

  it('儲存空間裡的存檔損壞：回報 rejected 與原因，內容不被改動', () => {
    const { storage, items, writes } = memoryStorage({ [saveStorageKey]: '{壞掉' })

    expect(createSaveStore(storage).load()).toEqual({ status: 'rejected', reason: 'not-json' })
    expect(items.get(saveStorageKey)).toBe('{壞掉')
    expect(writes).toEqual([])
  })

  it('備份損壞的存檔：原文複製到備份欄位，主存檔不動；沒有存檔時不寫任何東西', () => {
    const corrupted = memoryStorage({ [saveStorageKey]: '{"version": 2, "亂寫": true}' })
    const store = createSaveStore(corrupted.storage)
    expect(store.load()).toEqual({ status: 'rejected', reason: 'unsupported-version' })

    store.backUpRaw()

    expect(corrupted.items.get(corruptBackupKey)).toBe('{"version": 2, "亂寫": true}')
    expect(corrupted.items.get(saveStorageKey)).toBe('{"version": 2, "亂寫": true}')

    const empty = memoryStorage()
    createSaveStore(empty.storage).backUpRaw()
    expect(empty.writes).toEqual([])
  })

  it('備份之後自動存檔寫新的主存檔：備份欄位仍是舊的原文', () => {
    const { storage, items } = memoryStorage({ [saveStorageKey]: '壞掉' })
    const store = createSaveStore(storage)
    store.backUpRaw()

    createAutosave(createGameWithCharacter(bareMap), store, () => new Date('2026-12-14T02:00:00.000Z')).persist()

    expect(items.get(corruptBackupKey)).toBe('壞掉')
    expect(store.load()).toMatchObject({ status: 'found', save: { character: { name: '艾倫' } } })
  })

  it('匯入損壞或版本不符的檔案：被拒並回報原因，現有存檔原封不動', () => {
    const existing = serializeSave(savedGame())
    const { storage, items, writes } = memoryStorage({ [saveStorageKey]: existing })
    const store = createSaveStore(storage)

    expect(store.importText('這不是 JSON')).toEqual({ ok: false, reason: 'not-json' })
    expect(store.importText(JSON.stringify({ ...savedGame(), version: 2 }))).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(store.importText(JSON.stringify(savedGame({ hp: 9999 })))).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.hp' })

    expect(items.get(saveStorageKey)).toBe(existing)
    expect(writes).toEqual([])
  })

  it('匯入有效的檔案：覆蓋現有存檔，之後讀得到新的', () => {
    const { storage } = memoryStorage({ [saveStorageKey]: serializeSave(savedGame()) })
    const store = createSaveStore(storage)
    const imported = savedGame({ level: 3, highestLevel: 3, hp: 100 })

    expect(store.importText(JSON.stringify(imported))).toEqual({ ok: true, save: imported })

    expect(store.load()).toEqual({ status: 'found', save: imported })
  })
})

describe('匯入之後、重新載入之前', () => {
  it('匯入成功後自動存檔再怎麼寫都不會蓋掉匯入的存檔', () => {
    const { storage, writes } = memoryStorage({ [saveStorageKey]: serializeSave(savedGame()) })
    const store = createSaveStore(storage)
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
    const store = createSaveStore(storage)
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
    const autosave = createAutosave(fight(toLevel2 + 5), createSaveStore(storage), clock)

    autosave.game.dispatch({ type: 'attack', monsterId: 1 })
    const events = collectUntil(autosave.game, events => events.some(event => event.type === 'save-due'))

    expect(events.some(event => event.type === 'level-up')).toBe(true)
    const stored = createSaveStore(storage).load()
    expect(stored).toMatchObject({ status: 'found', save: { savedAt: '2026-12-14T02:00:00.000Z', character: { level: 2, exp: 5, unspentPoints: 1 } } })
    expect(items.size).toBe(1)
  })

  it('沒升級的擊殺不寫入', () => {
    const { storage, writes } = memoryStorage()
    const autosave = createAutosave(fight(toLevel2 - 1), createSaveStore(storage), clock)

    autosave.game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(autosave.game, events => events.some(event => event.type === 'killed'))

    expect(writes).toEqual([])
  })

  it('persist 立即寫入目前狀態；建角前什麼都不寫', () => {
    const empty = memoryStorage()
    createAutosave(createTestGame(bareMap), createSaveStore(empty.storage), clock).persist()
    expect(empty.writes).toEqual([])

    const { storage } = memoryStorage()
    createAutosave(createGameWithCharacter(bareMap), createSaveStore(storage), clock).persist()
    expect(createSaveStore(storage).load()).toMatchObject({ status: 'found', save: { savedAt: '2026-12-14T02:00:00.000Z', character: { name: '艾倫' } } })
  })

  it('存下的檔案可以讀回成一局新遊戲，等級與經驗相同', () => {
    const { storage } = memoryStorage()
    const autosave = createAutosave(fight(toLevel2 + 5), createSaveStore(storage), clock)
    autosave.game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(autosave.game, events => events.some(event => event.type === 'save-due'))

    const stored = createSaveStore(storage).load()
    if (stored.status !== 'found') throw new Error('應該已有存檔')
    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: { dummy: monsterKind() }, items: testItems, skills: testSkills, save: stored.save })

    expect(loaded.snapshot().character).toMatchObject({ level: 2, exp: 5 })
  })
})
