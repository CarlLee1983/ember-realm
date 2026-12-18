import { parseSave, serializeSave, type SaveData, type SaveGear, type SaveRejection } from '../core/save'
import type { Classes } from '../data/classes'

const format = 'ember-realm-roster'
export const maxImportBytes = 5 * 1024 * 1024
/** 每個 UTF-16 單元最多三個 UTF-8 位元組。一般存檔不必另建 Blob。 */
export function exceedsLimit(text: string): boolean {
  return text.length * 3 > maxImportBytes && new Blob([text]).size > maxImportBytes
}

/** 記憶體中最近使用者排在首位。revision 0 代表尚未建立名冊的單角 v8。 */
export interface Progress {
  revision: number
  characters: { id: string; save: SaveData }[]
}

/** 以原文比對並行寫入，序號只在本機遞增，不讓外來極值推到不安全的整數。 */
export function nextRevision(revision: number) {
  return revision === Number.MAX_SAFE_INTEGER ? 1 : revision + 1
}

export const single = (save: SaveData): Progress => ({ revision: 0, characters: [{ id: 'hero-1', save }] })

type ReadProgress =
  | { ok: true; progress: Progress }
  | { ok: false; reason: SaveRejection; detail?: string }

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const invalid = (detail: string): ReadProgress => ({ ok: false, reason: 'invalid-structure', detail })

export function readProgress(
  text: string, classes: Classes, gear: SaveGear, source: 'adventure' | 'roster' | 'import',
): ReadProgress {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }
  // 本機由主鍵決定格式，保留舊版本判斷。只有外部檔案需要辨識名冊標記。
  if (source === 'adventure' || (source === 'import' && (!object(data) || data.format !== format))) {
    const parsed = parseSave(data, classes, gear)
    return parsed.ok ? { ok: true, progress: single(parsed.save) } : parsed
  }
  if (!object(data) || data.format !== format || data.version !== 1) return invalid('format')
  const { revision, characters, selected } = data
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) return invalid('revision')
  if (!Array.isArray(characters) || !characters.length) return invalid('characters')
  const ids = new Set<string>()
  const names = new Set<string>()
  const result: Progress = { revision, characters: [] }
  for (const entry of characters) {
    if (!object(entry) || !object(entry.save) || 'storage' in entry.save) return invalid('characters.save')
    const { id } = entry
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() || ids.has(id)) return invalid('characters.id')
    ids.add(id)
    // 倉庫與背包的驗證相互獨立。只驗一次共用倉庫，避免大檔隨角色數放大。
    const storage = result.characters[0]?.save.storage
    const parsed = parseSave({ ...entry.save, storage: storage ? [] : data.storage }, classes, gear)
    if (!parsed.ok) return parsed
    const name = parsed.save.character.name.trim()
    if (names.has(name)) return invalid('character.name')
    names.add(name)
    if (storage) parsed.save.storage = storage
    result.characters.push({ id, save: parsed.save })
  }
  const index = result.characters.findIndex(hero => hero.id === selected)
  if (index < 0) return invalid('selected')
  result.characters.unshift(...result.characters.splice(index, 1))
  return { ok: true, progress: result }
}

export function encode(progress: Progress): string {
  const { revision, characters } = progress
  const current = characters[0]
  if (!revision) {
    const text = serializeSave(current.save)
    return exceedsLimit(text) ? JSON.stringify(current.save) : text
  }
  return JSON.stringify({
    format, version: 1, revision, selected: current.id,
    characters: characters.map(({ id, save: { storage, ...save } }) => ({ id, save })),
    storage: current.save.storage,
  })
}

/** 建角只帶入已存的倉庫，絕不能以新角的初始空倉覆蓋。 */
export function update(progress: Progress, selected: string | null, current: SaveData): Progress | undefined {
  const { revision, characters } = progress
  let id: string
  const chosen = characters.find(hero => hero.id === selected)
  if (chosen) {
    id = chosen.id
    if (chosen.save.character.name.trim() !== current.character.name.trim()) return
  } else {
    if (selected !== null || characters.some(hero => hero.save.character.name.trim() === current.character.name.trim())) return
    const ids = new Set(characters.map(hero => hero.id))
    let next = characters.length + 1
    while (ids.has('hero-' + next)) next++
    id = 'hero-' + next
  }
  const storage = chosen ? current.storage : characters[0].save.storage
  return {
    revision: revision || !chosen ? nextRevision(revision) : 0,
    characters: [
      { id, save: { ...current, storage } },
      ...characters.filter(hero => hero.id !== id).map(hero => ({ id: hero.id, save: { ...hero.save, storage } })),
    ],
  }
}
