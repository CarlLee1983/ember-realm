import type { Classes } from '../data/classes'
import { encode, exceedsLimit, nextRevision, readProgress, single, update, type Progress } from './roster'
import type { SaveData, SaveGear, SaveRejection } from '../core/save'

/** localStorage 的最小介面；測試傳記憶體版，正式用 window.localStorage。 */
export interface StorageLike {
  /** 分頁隱藏或已失去寫入權時，暫停遊戲時鐘。 */
  canAdvance?(): boolean
  oversized?(text: string): void
  /** 瀏覽器要在回復備份後才釋放鎖，兩筆寫入共用一次錯誤處理。 */
  writeConfirmedImport?(conflict: LegacyConflict, text: string): boolean
  getItem(key: string): string | null
  /** 已提示玩家並停寫時回傳 false，匯入不得接著重新載入。 */
  setItem(key: string, value: string, confirmedLegacy?: boolean): void | false
}

export { maxImportBytes } from './roster'
export const rosterStorageKey = 'ember-realm:roster'
export const previousSaveKey = 'ember-realm:save'
export const saveStorageKey = 'ember-realm:adventure'
/** 啟動時讀不出來的存檔會原文複製到這裡，之後自動存檔蓋掉主存檔也不會丟。 */
export const corruptBackupKey = `${saveStorageKey}.corrupt`
/** 版本不符的舊版存檔原文保留在這裡；已有一份時要玩家確認才取代。 */
export const legacyBackupKey = `${saveStorageKey}.legacy`

/**
 * 舊程式仍可能定時覆寫自己的欄位。只在持有新版的鎖且沒有新版主檔時複製原文。
 * 主檔最後寫，備份中途失敗仍可重試，已寫好的備份不覆蓋。
 */
export function copyPreviousProgress(storage: StorageLike) {
  if (storage.getItem(rosterStorageKey) !== null || storage.getItem(saveStorageKey) !== null) return
  for (const suffix of ['.legacy', '.corrupt', '']) {
    const destination = saveStorageKey + suffix
    const raw = storage.getItem(previousSaveKey + suffix)
    if (raw !== null && storage.getItem(destination) === null && storage.setItem(destination, raw) === false) {
      throw new Error('無法保留原存檔')
    }
  }
}

export type StoredSave =
  | { readonly status: 'empty' }
  | { readonly status: 'corrupt-roster'; readonly text: string }
  | { readonly status: 'found'; readonly save: SaveData }
  | { readonly status: 'rejected'; readonly reason: SaveRejection; readonly detail?: string }

export type ImportResult =
  | { readonly ok: true; readonly save: SaveData }
  | { readonly ok: false; readonly reason: SaveRejection | 'storage-error' | 'needs-confirmation' | 'cancelled'; readonly detail?: string }

/** 讀不出來的主存檔備份得如何：copied 已複製；needs-confirmation 保留位置已有一份舊版存檔，沒有覆蓋，要玩家確認才取代。 */
export type BackupOutcome = 'copied' | 'needs-confirmation'

export interface SaveStore {
  canAdvance(): boolean
  load(): StoredSave
  roster(): readonly SaveData[]
  choose(index: number | null): SaveData | undefined
  exportText(current?: SaveData): string
  /** 匯入成功之後就不再寫入：頁面即將重新載入，舊局的狀態不能蓋掉剛匯入的存檔。 */
  write(save: SaveData): void | false
  /** 把讀不出來的主存檔原文複製到備份欄位；主存檔不動。版本不符的舊版存檔進保留位置，已有一份時不覆蓋。沒有存檔時什麼都不做。 */
  backUpRaw(reason: SaveRejection): BackupOutcome
  /** 玩家確認後，用主存檔的原文取代保留位置的舊版存檔。 */
  replaceLegacy(): boolean
  /** 保留位置的舊版存檔原文；沒有就是 null。選項視窗匯出用。 */
  legacyText(): string | null
  /** 匯入存檔文字：驗證通過才覆蓋現有存檔；被拒時儲存空間完全不動。 */
  importText(text: string, confirmLegacy?: boolean, confirmReplacement?: (corruptOriginal?: string) => boolean): ImportResult
}

interface LegacyConflict {
  readonly target?: string
  readonly original: string
  readonly kept: string
}

/** 主檔失敗時只撤回本次備份寫入，不碰其他分頁已改動的內容。 */
export function writeConfirmedImport(
  storage: StorageLike, { original, kept, target = saveStorageKey }: LegacyConflict, text: string,
  onBackupFailure?: (error: unknown) => boolean,
): boolean {
  if (storage.getItem(saveStorageKey) !== original || storage.getItem(legacyBackupKey) !== kept) return false
  try {
    if (storage.setItem(legacyBackupKey, original) === false) return false
  } catch (error) {
    if (onBackupFailure) return onBackupFailure(error)
    throw error
  }
  let committed = false
  try {
    if (storage.getItem(saveStorageKey) !== original || storage.getItem(legacyBackupKey) !== original) return false
    if (storage.getItem(rosterStorageKey) !== null) return false
    committed = storage.setItem(target, text) !== false
    return committed
  } finally {
    if (!committed && storage.getItem(legacyBackupKey) === original) storage.setItem(legacyBackupKey, kept)
  }
}

export function createSaveStore(storage: StorageLike, classes: Classes, gear: SaveGear): SaveStore {
  let imported = false
  let oversized = false
  let pendingLegacy: LegacyConflict | null = null

  const raw = storage.getItem(rosterStorageKey)
  const text = raw ?? storage.getItem(saveStorageKey)
  const parsed = text === null ? undefined : readProgress(text, classes, gear, raw === null ? 'adventure' : 'roster')
  const fallback: StoredSave = raw !== null && !parsed?.ok ? { status: 'corrupt-roster', text: raw }
    : parsed && !parsed.ok ? { status: 'rejected', reason: parsed.reason, detail: parsed.detail }
    : { status: 'empty' }
  let progress = parsed?.ok ? parsed.progress : undefined
  let selected = progress?.characters[0].id ?? null

  function withCurrent(current: SaveData) {
    return progress ? update(progress, selected, current) : single(current)
  }

  function accept(next: Progress) {
    progress = next
    selected = next.characters[0].id
  }

  // 不覆蓋不同的壞檔，同一原文重試時重用上次的備份。
  function preserveCorrupt(base: string, original: string) {
    for (let n = 0; ; n++) {
      const key = n ? base + '.' + n : base
      const kept = storage.getItem(key)
      if (kept === original) return
      if (kept !== null) continue
      if (storage.setItem(key, original) === false) throw new Error('無法備份原檔')
      return
    }
  }

  function replaceLegacy() {
    if (imported || pendingLegacy === null || storage.setItem(legacyBackupKey, pendingLegacy.original, true) === false) return false
    pendingLegacy = null
    return true
  }

  return {
    canAdvance: () => !imported && !oversized && fallback.status !== 'corrupt-roster' && (storage.canAdvance?.() ?? true),
    load() {
      return progress ? { status: 'found', save: progress.characters[0].save } : fallback
    },
    roster: () => progress?.characters.map(hero => hero.save) ?? [],
    choose(index) {
      const hero = index === null ? undefined : progress?.characters[index]
      if (index !== null && !hero) throw new Error('查無角色')
      selected = hero?.id ?? null
      return hero?.save
    },
    exportText(current) {
      const next = current ? withCurrent(current) : progress
      if (!next) throw new Error('沒有可匯出的進度')
      return encode(next)
    },
    backUpRaw(reason) {
      const text = storage.getItem(saveStorageKey)
      if (text === null) return 'copied'
      const legacy = reason === 'unsupported-version'
      if (legacy) {
        const kept = storage.getItem(legacyBackupKey)
        if (kept !== null && kept !== text) {
          pendingLegacy = { original: text, kept }
          return 'needs-confirmation'
        }
      }
      if (!legacy) preserveCorrupt(corruptBackupKey, text)
      else if (storage.setItem(legacyBackupKey, text) === false) throw new Error('無法備份原檔')
      return 'copied'
    },
    replaceLegacy,
    legacyText: () => storage.getItem(legacyBackupKey),
    write(save) {
      if (imported || oversized || pendingLegacy || fallback.status === 'corrupt-roster') return false
      const next = withCurrent(save)
      if (!next) return false
      const serialized = encode(next)
      if (exceedsLimit(serialized)) {
        oversized = true
        storage.oversized?.(serialized)
        return false
      }
      if (storage.setItem(next.revision ? rosterStorageKey : saveStorageKey, serialized) === false) return false
      accept(next)
    },
    importText(text, confirmLegacy = false, confirmReplacement) {
      if (imported || oversized) return { ok: false, reason: 'storage-error' }
      if (exceedsLimit(text)) return { ok: false, reason: 'invalid-structure', detail: '5 MiB' }
      const parsed = readProgress(text, classes, gear, 'import')
      if (!parsed.ok) return parsed
      if (pendingLegacy && !confirmLegacy) return { ok: false, reason: 'needs-confirmation' }
      const next = parsed.progress
      if (raw !== null || progress?.revision || next.revision) next.revision = nextRevision(progress?.revision ?? 0)
      const target = next.revision ? rosterStorageKey : saveStorageKey
      const serialized = encode(next)
      if (exceedsLimit(serialized)) return { ok: false, reason: 'invalid-structure', detail: '5 MiB' }
      try {
        if (fallback.status === 'corrupt-roster') {
          if (!confirmReplacement?.(fallback.text)) return { ok: false, reason: 'cancelled' }
          preserveCorrupt(rosterStorageKey + '.corrupt', fallback.text)
        } else if (progress && confirmReplacement && !confirmReplacement()) {
          return { ok: false, reason: 'cancelled' }
        }
        const conflict = pendingLegacy && { ...pendingLegacy, target }
        const ok = conflict
          ? storage.writeConfirmedImport?.(conflict, serialized) ?? writeConfirmedImport(storage, conflict, serialized)
          : storage.setItem(target, serialized) !== false
        if (!ok) return { ok: false, reason: 'storage-error' }
      } catch {
        return { ok: false, reason: 'storage-error' }
      }
      imported = true
      accept(parsed.progress)
      return { ok: true, save: parsed.progress.characters[0].save }
    },
  }
}
