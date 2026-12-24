import { describe, expect, it, vi } from 'vitest'
import { beginAdventure } from './progress-owner'
import { createGame } from '../core/game'
import { parseMap } from '../core/map'
import { mulberry32 } from '../core/random'
import { saveVersion, serializeSave, type SaveData } from '../core/save'
import { collectUntil, createGameWithCharacter, createGameWithInventory, noGear, wardenPoints, createTestGame, monsterKind, scriptedRandom, singleMapWorld, testItems, testSkills, saveGear, testClasses, gearData } from '../core/test-support'
import { experienceCurve } from '../core/experience'
import { createAutosave } from './autosave'
import { copyPreviousProgress, corruptBackupKey, createSaveStore, legacyBackupKey, saveStorageKey, type StorageLike } from './save-store'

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

it('儲存空間拒絕寫入時，匯入失敗、保留原檔，恢復寫入後仍能自動存檔', () => {
  const original = serializeSave(savedGame())
  const { storage, items } = memoryStorage({ [saveStorageKey]: original })
  let blocked = true
  const store = createSaveStore({
    getItem: storage.getItem,
    setItem(key, value) {
      if (blocked) return false
      storage.setItem(key, value)
    },
  }, testClasses, saveGear)
  expect(store.importText(serializeSave(savedGame({ level: 3, highestLevel: 3 })))).toEqual({ ok: false, reason: 'storage-error' })
  expect(items.get(saveStorageKey)).toBe(original)
  blocked = false
  store.write(savedGame({ hp: 1 }))
  expect(store.load()).toMatchObject({ status: 'found', save: { character: { hp: 1 } } })
})

it('分頁隱藏時遊戲時間停止，仍可把目前進度存下來', () => {
  const { storage } = memoryStorage()
  let visible = false
  const store = createSaveStore({ ...storage, canAdvance: () => visible }, testClasses, saveGear)
  const autosave = createAutosave(createGameWithCharacter(bareMap), store)
  const before = autosave.game.snapshot().timeMs
  autosave.game.advance(1000)
  expect(autosave.game.snapshot().timeMs).toBe(before)
  autosave.persist()
  expect(store.load()).toMatchObject({ status: 'found', save: { character: { name: '艾倫' } } })
  visible = true
  autosave.game.advance(1000)
  expect(autosave.game.snapshot().timeMs).toBe(before + 1000)
})

it('完成匯入後，舊分頁尚未結束的其他檔案讀取不能再覆蓋它', () => {
  const { storage, writes } = memoryStorage()
  const store = createSaveStore(storage, testClasses, saveGear)
  const first = savedGame({ hp: 2 })
  expect(store.importText(serializeSave(first)).ok).toBe(true)
  expect(store.importText(serializeSave(savedGame({ hp: 1 }))).ok).toBe(false)
  expect(store.load()).toEqual({ status: 'found', save: first })
  expect(writes).toEqual([saveStorageKey])
})

it('儲存空間拒絕備份時，不會誤報已複製原檔', () => {
  const { storage } = memoryStorage({ [saveStorageKey]: '{"version": 7}' })
  const store = createSaveStore({ ...storage, setItem: () => false }, testClasses, saveGear)
  expect(() => store.backUpRaw('unsupported-version')).toThrow()
  expect(() => store.backUpRaw('not-json')).toThrow()
})

it('保留位置衝突時，建角與匯入都須先確認，無效匯入不取代任何舊檔', () => {
  const raw = '{"version": 7}'
  const earlier = '{"version": 1}'
  const { storage, items, writes } = memoryStorage({ [saveStorageKey]: raw, [legacyBackupKey]: earlier })
  const store = createSaveStore(storage, testClasses, saveGear)
  expect(store.backUpRaw('unsupported-version')).toBe('needs-confirmation')
  const valid = serializeSave(savedGame())
  expect(store.importText(valid)).toEqual({ ok: false, reason: 'needs-confirmation' })
  expect(store.importText('{', true)).toEqual({ ok: false, reason: 'not-json' })
  store.write(savedGame())
  expect(writes).toEqual([])
  expect(store.importText(valid, true).ok).toBe(true)
  expect(writes).toEqual([legacyBackupKey, saveStorageKey])
  expect(items.get(legacyBackupKey)).toBe(raw)
  expect(store.load()).toEqual({ status: 'found', save: savedGame() })
})

it('上版損壞主檔與舊版備份複製中斷，可重試且不會改動上版資料', () => {
  const previous = 'ember-realm:save'
  const { storage, items } = memoryStorage({ [previous]: '{壞掉', [previous + '.legacy']: '{"version":1}' })
  expect(() => copyPreviousProgress({
    getItem: storage.getItem,
    setItem(key, text) {
      if (key === saveStorageKey) return false
      storage.setItem(key, text)
    },
  })).toThrow()
  expect(items.has(saveStorageKey)).toBe(false)
  expect(items.get(legacyBackupKey)).toBe('{"version":1}')
  copyPreviousProgress(storage)
  const store = createSaveStore(storage, testClasses, saveGear)
  expect(store.load()).toMatchObject({ status: 'rejected', reason: 'not-json' })
  store.backUpRaw('not-json')
  expect(items.get(corruptBackupKey)).toBe('{壞掉')
  expect(items.get(previous)).toBe('{壞掉')
  expect(items.get(previous + '.legacy')).toBe('{"version":1}')
})

it('確認取代後若備份寫入失敗，匯入與自動存檔都不會覆蓋主檔', () => {
  const raw = '{"version": 7}'
  const kept = '{"version": 1}'
  const { storage, writes } = memoryStorage({ [saveStorageKey]: raw, [legacyBackupKey]: kept })
  const store = createSaveStore({
    getItem: storage.getItem,
    setItem(key, text) {
      if (key === legacyBackupKey) return false
      storage.setItem(key, text)
    },
  }, testClasses, saveGear)
  expect(store.backUpRaw('unsupported-version')).toBe('needs-confirmation')
  expect(store.importText(serializeSave(savedGame()), true)).toEqual({ ok: false, reason: 'storage-error' })
  store.write(savedGame())
  expect(writes).toEqual([])
})

it('拒絕繼承屬性及過多裝備，儲存中的原文不變', () => {
  const base = savedGame()
  const raw = serializeSave(base)
  const { storage, writes } = memoryStorage({ [saveStorageKey]: raw })
  const store = createSaveStore(storage, testClasses, saveGear)
  for (const item of [{ itemId: 'constructor', quantity: 1 }, { itemId: 'sword', quantity: 4294967296 }]) {
    expect(store.importText(JSON.stringify({ ...base, inventory: { ...base.inventory, pack: [{ ...item, enhancement: 0 }] } }))).toMatchObject({ ok: false, reason: 'invalid-structure' })
  }
  expect(storage.getItem(saveStorageKey)).toBe(raw)
  expect(writes).toEqual([])
})

it.each(['false', 'throw', 'external'] as const)('確認匯入的第二次寫入失敗（%s），保留原備份或其他分頁的新內容', failure => {
  const raw = '{"version": 7}'
  const kept = '{"version": 1}'
  const external = '{"version": 2}'
  const { storage, items } = memoryStorage({ [saveStorageKey]: raw, [legacyBackupKey]: kept })
  const store = createSaveStore({
    getItem: storage.getItem,
    setItem(key, text) {
      if (key === saveStorageKey) {
        if (failure === 'external') items.set(legacyBackupKey, external)
        if (failure === 'throw') throw new Error('full')
        return false
      }
      storage.setItem(key, text)
    },
  }, testClasses, saveGear)
  expect(store.backUpRaw('unsupported-version')).toBe('needs-confirmation')
  const valid = serializeSave(savedGame())
  expect(store.importText(valid, true)).toEqual({ ok: false, reason: 'storage-error' })
  expect(items.get(legacyBackupKey)).toBe(failure === 'external' ? external : kept)
  expect(store.importText(valid)).toEqual({ ok: false, reason: 'needs-confirmation' })
  store.write(savedGame())
  expect(items.get(saveStorageKey)).toBe(raw)
})

it('從單角新增角色只寫一次名冊，原單角不變；換角共用同一份倉庫和各自的背包', () => {
  const sword = { itemId: 'sword', enhancement: 3, quantity: 1 }
  const first = { ...savedGame(), storage: [sword] }
  const second = savedGame()
  second.character.name = '小安'
  const raw = serializeSave(first)
  const { storage, items, writes } = memoryStorage({ [saveStorageKey]: raw })
  const open = () => createSaveStore(storage, testClasses, saveGear)
  const store = open()
  expect(store.load()).toEqual({ status: 'found', save: first })
  expect(store.choose(null)).toBeUndefined()
  expect(writes).toEqual([])
  store.write(second)
  expect(writes).toEqual(['ember-realm:roster'])
  expect(items.get(saveStorageKey)).toBe(raw)
  const roster = JSON.parse(items.get('ember-realm:roster')!)
  expect(roster).toMatchObject({ version: 1, format: 'ember-realm-roster', revision: 1, storage: [sword] })
  expect(roster.characters).toHaveLength(2)
  for (const entry of roster.characters) expect(entry.save).not.toHaveProperty('storage')

  const resumed = open()
  expect(resumed.roster()).toEqual([{ ...second, storage: [sword] }, first])
  const selected = resumed.choose(0)!
  resumed.write({ ...selected, inventory: { ...selected.inventory, pack: [sword] }, storage: [] })
  const switched = open()
  expect(switched.choose(1)).toEqual({ ...first, storage: [] })
  switched.write({ ...first, storage: [] })
  expect(open().roster().map(s => [s.character.name, s.inventory.pack, s.storage]))
    .toEqual([['艾倫', [], []], ['小安', [sword], []]])
  const latest = JSON.parse(items.get('ember-realm:roster')!)
  expect(latest.selected).toBe(roster.characters[1].id)
  expect(latest.revision).toBe(3)
})

it('名冊裡每個角色各記各的下樓口，沒有這個欄位的角色讀回來仍沒有', () => {
  const first = { ...savedGame(), foundStairs: ['dungeon'] }
  const { storage, items } = memoryStorage({ [saveStorageKey]: serializeSave(first) })
  const store = createSaveStore(storage, testClasses, saveGear)
  store.choose(null)
  const second = savedGame()
  second.character.name = '小安'
  store.write(second)

  const roster = createSaveStore(storage, testClasses, saveGear).roster()

  expect(roster.map(save => [save.character.name, save.foundStairs])).toEqual([['小安', undefined], ['艾倫', ['dungeon']]])
  expect(JSON.parse(items.get('ember-realm:roster')!).characters).toHaveLength(2)
})

function twoHeroes() {
  const { storage } = memoryStorage({ [saveStorageKey]: serializeSave(savedGame()) })
  const store = createSaveStore(storage, testClasses, saveGear)
  store.choose(null)
  const second = savedGame()
  second.character.name = '小安'
  store.write(second)
  return { storage, store, second }
}

it('舊名冊未選取的角色也會保留聖殿返獵點，換角前再次存檔不會重複換算經驗', () => {
  const { store, second } = twoHeroes()
  const raw = JSON.parse(store.exportText(second))
  const idle = raw.characters[1].save
  delete idle.experienceCurveVersion
  Object.assign(idle.character, { level: 50, highestLevel: 50, exp: 123 })
  idle.resumeEffects = { buffs: [], cooldowns: [], hearthMark: { mapId: 'temple', x: 12, y: 51 } }
  const { storage } = memoryStorage({ 'ember-realm:roster': JSON.stringify(raw) })
  const open = () => createSaveStore(storage, testClasses, saveGear)
  const first = open()
  first.write(first.choose(0)!)
  expect(open().choose(1)).toMatchObject({
    character: { name: '艾倫', level: 50, exp: 492 },
    resumeEffects: { hearthMark: { mapId: 'temple', x: 12, y: 50 } },
  })
})

it('匯出含尚未寫入的角色及共用倉庫，匯入前驗證所有角色，確認後才取代整份', () => {
  const { store, second } = twoHeroes()
  const changed = { ...second, muted: true, storage: [{ itemId: 'sword', enhancement: 3, quantity: 1 }] }
  const backup = store.exportText(changed)
  const { storage, writes } = memoryStorage({ [saveStorageKey]: serializeSave(savedGame()) })
  const restore = createSaveStore(storage, testClasses, saveGear)
  let confirmations = 0
  const cancel = () => { confirmations++; return false }
  const bad = JSON.parse(backup)
  bad.characters[1].save.character.hp = 99999
  expect(restore.importText(JSON.stringify(bad), false, cancel)).toMatchObject({ ok: false, reason: 'invalid-structure' })
  expect(confirmations).toBe(0)
  expect(restore.importText(backup, false, cancel)).toEqual({ ok: false, reason: 'cancelled' })
  expect(confirmations).toBe(1)
  expect(writes).toEqual([])
  expect(restore.importText(backup, false, () => true)).toEqual({ ok: true, save: changed })
  expect(restore.write(savedGame())).toBe(false)
  expect(writes).toEqual(['ember-realm:roster'])
  const reloaded = createSaveStore(storage, testClasses, saveGear)
  expect(reloaded.roster()).toEqual([changed, { ...savedGame(), storage: changed.storage }])
  expect(reloaded.importText(serializeSave(savedGame()), false, () => true).ok).toBe(true)
  expect(writes).toEqual(['ember-realm:roster', 'ember-realm:roster'])
  expect(createSaveStore(storage, testClasses, saveGear).roster()).toEqual([savedGame()])
})

it('建角、存入、領取在 dispatch 成功時已寫入，不必等到下一幀，拒絕時不寫', () => {
  const { storage, writes } = memoryStorage()
  const store = createSaveStore(storage, testClasses, saveGear)
  const fresh = createAutosave(createTestGame(bareMap), store)
  expect(fresh.game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: wardenPoints }).ok).toBe(true)
  expect(writes).toEqual([saveStorageKey])
  const town = parseMap([row], { x: 0, y: 0 }, [], {
    npcs: [{ id: 'vault', role: 'storekeeper', name: '倉庫管理員', at: { x: 1, y: 0 } }],
  })
  const sword = { itemId: 'sword', enhancement: 3, quantity: 1 }
  const core = createGameWithInventory(town, { gold: 50, pack: [sword], ...noGear })
  const saves = createAutosave(core, store)
  expect(saves.game.dispatch({ type: 'withdraw', itemId: 'sword', enhancement: 3 }).ok).toBe(false)
  expect(writes).toHaveLength(1)
  expect(saves.game.dispatch({ type: 'deposit', itemId: 'sword', enhancement: 3 }).ok).toBe(true)
  expect(store.load()).toMatchObject({ save: { inventory: { pack: [], gold: 50 }, storage: [sword] } })
  expect(saves.game.dispatch({ type: 'withdraw', itemId: 'sword', enhancement: 3 }).ok).toBe(true)
  expect(store.load()).toMatchObject({ save: { inventory: { pack: [sword], gold: 0 }, storage: [] } })
  expect(saves.game.drainEvents().filter(event => event.type === 'save-due')).toHaveLength(2)
  expect(writes).toHaveLength(3)
  saves.game.dispatch({ type: 'deposit', itemId: 'sword', enhancement: 3 })
  saves.game.dispatch({ type: 'set-muted', muted: true })
  saves.game.drainEvents()
  expect(store.load()).toMatchObject({ save: { muted: true } })
})

it('名冊損壞不能改用單角或建角覆蓋，驗證復原後仍保留損壞的原文', () => {
  const key = 'ember-realm:roster'
  const { store } = twoHeroes()
  const raw = JSON.parse(store.exportText())
  const older = serializeSave(savedGame())
  for (const broken of [
    '{', older, JSON.stringify({ ...raw, selected: 'missing' }),
    JSON.stringify({ ...raw, revision: -1 }),
    JSON.stringify({ ...raw, storage: [{ itemId: 'sword', quantity: 81, enhancement: 0 }] }),
    JSON.stringify({ ...raw, characters: [raw.characters[0], raw.characters[0]] }),
    JSON.stringify({ ...raw, characters: [raw.characters[0], { ...raw.characters[0], id: 'duplicate-name' }] }),
    JSON.stringify({ ...raw, characters: [...raw.characters, { id: 'extra', save: savedGame() }] }),
  ]) {
    const { storage, items, writes } = memoryStorage({ [key]: broken, [saveStorageKey]: older, [key + '.corrupt']: '原本的備份' })
    const recovery = createSaveStore(storage, testClasses, saveGear)
    expect(recovery.load()).toEqual({ status: 'corrupt-roster', text: broken })
    expect(recovery.canAdvance()).toBe(false)
    expect(recovery.write(savedGame())).toBe(false)
    expect(recovery.importText('{').ok).toBe(false)
    expect(writes).toEqual([])
    const cancel = vi.fn(() => false)
    expect(recovery.importText(older, false, cancel)).toEqual({ ok: false, reason: 'cancelled' })
    expect(cancel).toHaveBeenCalledWith(broken)
    expect(writes).toEqual([])
    expect(recovery.importText(store.exportText()).ok).toBe(false)
    expect(writes).toEqual([])
    const confirm = vi.fn(() => true)
    expect(recovery.importText(store.exportText(), false, confirm).ok).toBe(true)
    expect(confirm).toHaveBeenCalledWith(broken)
    expect(items.get(key + '.corrupt')).toBe('原本的備份')
    expect(items.get(key + '.corrupt.1')).toBe(broken)
    expect(items.get(saveStorageKey)).toBe(older)
    expect(createSaveStore(storage, testClasses, saveGear).roster()).toEqual(store.roster())
  }
})

it('取得主檔鎖後、選角前不寫入。選角後離頁才存最後狀態並停止寫入', () => {
  const { storage, writes } = memoryStorage({ [saveStorageKey]: serializeSave(savedGame()) })
  const win = Object.assign(new EventTarget(), { setInterval: vi.fn(), clearInterval: vi.fn() })
  const request = vi.fn((_key, _options, run) => run({}))
  vi.stubGlobal('window', win)
  vi.stubGlobal('navigator', { locks: { request } })
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('localStorage', storage)
  try {
    let enter!: () => void
    beginAdventure((locked, activate) => {
      const store = createSaveStore(locked, testClasses, saveGear)
      enter = () => {
        const autosave = createAutosave(createGameWithCharacter(bareMap), store)
        activate(autosave)
        autosave.game.dispatch({ type: 'set-muted', muted: true })
      }
    })
    expect(request.mock.calls[0][0]).toBe(saveStorageKey)
    expect(writes).toEqual([])
    enter()
    win.dispatchEvent(new Event('pagehide'))
    win.dispatchEvent(new Event('pagehide'))
    expect(writes).toEqual([saveStorageKey])
    expect(createSaveStore(storage, testClasses, saveGear).load()).toMatchObject({ save: { muted: true } })
  } finally {
    vi.unstubAllGlobals()
  }
})

it('名冊寫入失敗時保留整份舊檔，救援檔含未存的最新角色與所有其他角色', () => {
  const { store, storage, second } = twoHeroes()
  const saved = storage.getItem('ember-realm:roster')
  const blocked = createSaveStore({ getItem: storage.getItem, setItem: () => false }, testClasses, saveGear)
  blocked.choose(1)
  const active = createAutosave(createGameWithCharacter(bareMap), blocked)
  active.game.dispatch({ type: 'set-muted', muted: true })
  expect(active.persist()).toBe(false)
  expect(storage.getItem('ember-realm:roster')).toBe(saved)
  expect(blocked.roster()).toEqual(store.roster())
  const restore = createSaveStore(memoryStorage().storage, testClasses, saveGear)
  expect(restore.importText(active.recoveryText()!).ok).toBe(true)
  expect(restore.roster()).toMatchObject([{ character: { name: '艾倫' }, muted: true }, second])
})

it('過大的名冊不可寫入，單角縮排造成的超額可改用緊密 JSON 往返', () => {
  const { storage, writes } = memoryStorage()
  const store = createSaveStore(storage, testClasses, saveGear)
  const big = savedGame()
  big.visitedSettlements = ['a'.repeat(5 * 1024 * 1024 - JSON.stringify(big).length - 5)]
  expect(store.importText(JSON.stringify(big)).ok).toBe(true)
  expect(new Blob([store.exportText()]).size).toBeLessThanOrEqual(5 * 1024 * 1024)
  const next = createSaveStore(storage, testClasses, saveGear)
  next.choose(null)
  const another = savedGame()
  another.character.name = '小安'
  expect(next.write(another)).toBe(false)
  expect(writes).toEqual([saveStorageKey])
})

it('確認舊版保留衝突後還原整份名冊，原單角仍保留，後續存檔不會回到已過期的原檔', () => {
  const raw = '{"version":7}'
  const earlier = '{"version":1}'
  const { storage, writes } = memoryStorage({ [saveStorageKey]: raw, [legacyBackupKey]: earlier })
  const store = createSaveStore(storage, testClasses, saveGear)
  const backup = twoHeroes().store.exportText()
  expect(store.backUpRaw('unsupported-version')).toBe('needs-confirmation')
  expect(store.importText(backup)).toEqual({ ok: false, reason: 'needs-confirmation' })
  expect(store.importText(backup, true).ok).toBe(true)
  expect(writes).toEqual([legacyBackupKey, 'ember-realm:roster'])
  expect(storage.getItem(saveStorageKey)).toBe(raw)
  expect(storage.getItem(legacyBackupKey)).toBe(raw)
  const resumed = createSaveStore(storage, testClasses, saveGear)
  expect(resumed.roster()).toHaveLength(2)
})

it('備份檔的 revision 接近整數上限，不能使第一次自動存檔變成損壞名冊', () => {
  const imported = JSON.parse(twoHeroes().store.exportText())
  imported.revision = Number.MAX_SAFE_INTEGER - 1
  const { storage } = memoryStorage()
  const open = () => createSaveStore(storage, testClasses, saveGear)
  expect(open().importText(JSON.stringify(imported)).ok).toBe(true)
  const active = open()
  active.write(active.choose(1)!)
  expect(open().roster()).toHaveLength(2)
})

it.each(['仍超額', '已騰出空間', '備份遭取代'])('延後的舊版備份須先完成才可提交名冊（%s）', situation => {
  const raw = '{"version":7}'
  const previous = 'ember-realm:save'
  const current = 'ember-realm:roster'
  const { storage, writes, items } = memoryStorage({ [previous]: raw })
  let attempts = 0
  const document = Object.assign(new EventTarget(), {
    body: { append: vi.fn() },
    createElement: () => ({ style: {}, setAttribute: vi.fn(), append: vi.fn(), showModal: vi.fn() }),
  })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setInterval: vi.fn(), clearInterval: vi.fn() }))
  vi.stubGlobal('document', document)
  vi.stubGlobal('navigator', { locks: { request: vi.fn((_key, _options, run) => run({})) } })
  vi.stubGlobal('localStorage', {
    getItem: storage.getItem,
    setItem(key: string, value: string) {
      if (key === legacyBackupKey) {
        if (++attempts === 1 || situation === '仍超額') throw new DOMException('full', 'QuotaExceededError')
        if (situation === '備份遭取代') value = '外來備份'
      }
      storage.setItem(key, value)
    },
  })
  try {
    let store!: ReturnType<typeof createSaveStore>
    beginAdventure((locked, activate) => {
      store = createSaveStore(locked, testClasses, saveGear)
      store.backUpRaw('unsupported-version')
      activate(createAutosave(createTestGame(bareMap), store))
    })
    expect(items.has(legacyBackupKey)).toBe(false)
    const ok = situation === '已騰出空間'
    expect(store.importText(twoHeroes().store.exportText()).ok).toBe(ok)
    expect(items.has(current)).toBe(ok)
    expect(items.get(previous)).toBe(raw)
    expect(items.get(saveStorageKey)).toBe(raw)
    if (ok) {
      expect(writes).toEqual([saveStorageKey, legacyBackupKey, current])
      expect(createSaveStore(storage, testClasses, saveGear).legacyText()).toBe(raw)
    } else {
      expect(store.canAdvance()).toBe(false)
      expect(items.get(legacyBackupKey)).toBe(situation === '備份遭取代' ? '外來備份' : undefined)
    }
  } finally {
    vi.unstubAllGlobals()
  }
})

it('單角主檔只按 v8 規則判別。舊版額外欄位不能繞過保留衝突，外部檔須有名冊標記才作名冊驗證', () => {
  const legacy = '{"version":7,"format":"legacy","characters":[]}'
  const older = '{"version":1}'
  const { storage, writes } = memoryStorage({ [saveStorageKey]: legacy, [legacyBackupKey]: older })
  const store = createSaveStore(storage, testClasses, saveGear)
  expect(store.load()).toEqual({ status: 'rejected', reason: 'unsupported-version' })
  expect(store.backUpRaw('unsupported-version')).toBe('needs-confirmation')
  expect(store.write(savedGame())).toBe(false)
  expect(store.importText(serializeSave(savedGame()))).toEqual({ ok: false, reason: 'needs-confirmation' })
  expect(writes).toEqual([])

  const valid = savedGame()
  const text = JSON.stringify({ ...valid, format: 'legacy', characters: [] })
  const single = createSaveStore(memoryStorage({ [saveStorageKey]: text }).storage, testClasses, saveGear)
  expect(single.load()).toEqual({ status: 'found', save: valid })
  const imported = createSaveStore(memoryStorage().storage, testClasses, saveGear)
  expect(imported.importText(legacy)).toEqual({ ok: false, reason: 'unsupported-version' })
  expect(imported.importText(text)).toEqual({ ok: true, save: valid })
  const invalid = JSON.stringify({ ...valid, format: 'ember-realm-roster' })
  const authoritative = createSaveStore(memoryStorage({ ['ember-realm:roster']: invalid, [saveStorageKey]: text }).storage, testClasses, saveGear)
  expect(authoritative.load()).toEqual({ status: 'corrupt-roster', text: invalid })
  expect(single.importText(invalid)).toMatchObject({ ok: false, reason: 'invalid-structure' })
})
