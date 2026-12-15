import type { Classes } from '../data/classes'
import { parseSaveText, serializeSave, type SaveData, type SaveGear, type SaveRejection } from '../core/save'

/** localStorage 的最小介面；測試傳記憶體版，正式用 window.localStorage。 */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const saveStorageKey = 'ember-realm:save'
/** 啟動時讀不出來的存檔會原文複製到這裡，之後自動存檔蓋掉主存檔也不會丟。 */
export const corruptBackupKey = `${saveStorageKey}.corrupt`
/** 版本不符的舊版存檔原文保留在這裡；已有一份時要玩家確認才取代。 */
export const legacyBackupKey = `${saveStorageKey}.legacy`

export type StoredSave =
  | { readonly status: 'empty' }
  | { readonly status: 'found'; readonly save: SaveData }
  | { readonly status: 'rejected'; readonly reason: SaveRejection; readonly detail?: string }

export type ImportResult =
  | { readonly ok: true; readonly save: SaveData }
  | { readonly ok: false; readonly reason: SaveRejection; readonly detail?: string }

/** 讀不出來的主存檔備份得如何：copied 已複製；needs-confirmation 保留位置已有一份舊版存檔，沒有覆蓋，要玩家確認才取代。 */
export type BackupOutcome = 'copied' | 'needs-confirmation'

export interface SaveStore {
  load(): StoredSave
  /** 匯入成功之後就不再寫入：頁面即將重新載入，舊局的狀態不能蓋掉剛匯入的存檔。 */
  write(save: SaveData): void
  /** 把讀不出來的主存檔原文複製到備份欄位；主存檔不動。版本不符的舊版存檔進保留位置，已有一份時不覆蓋。沒有存檔時什麼都不做。 */
  backUpRaw(reason: SaveRejection): BackupOutcome
  /** 玩家確認後，用主存檔的原文取代保留位置的舊版存檔。 */
  replaceLegacy(): void
  /** 保留位置的舊版存檔原文；沒有就是 null。選項視窗匯出用。 */
  legacyText(): string | null
  /** 匯入存檔文字：驗證通過才覆蓋現有存檔；被拒時儲存空間完全不動。 */
  importText(text: string): ImportResult
}

export function createSaveStore(storage: StorageLike, classes: Classes, gear: SaveGear): SaveStore {
  let imported = false
  return {
    load() {
      const text = storage.getItem(saveStorageKey)
      if (text === null) return { status: 'empty' }
      const parsed = parseSaveText(text, classes, gear)
      return parsed.ok ? { status: 'found', save: parsed.save } : { status: 'rejected', reason: parsed.reason, detail: parsed.detail }
    },
    backUpRaw(reason) {
      const text = storage.getItem(saveStorageKey)
      if (text === null) return 'copied'
      if (reason !== 'unsupported-version') {
        storage.setItem(corruptBackupKey, text)
        return 'copied'
      }
      const kept = storage.getItem(legacyBackupKey)
      if (kept !== null && kept !== text) return 'needs-confirmation'
      storage.setItem(legacyBackupKey, text)
      return 'copied'
    },
    replaceLegacy() {
      const text = storage.getItem(saveStorageKey)
      if (text !== null) storage.setItem(legacyBackupKey, text)
    },
    legacyText: () => storage.getItem(legacyBackupKey),
    write(save) {
      if (!imported) storage.setItem(saveStorageKey, serializeSave(save))
    },
    importText(text) {
      const parsed = parseSaveText(text, classes, gear)
      if (parsed.ok) {
        storage.setItem(saveStorageKey, serializeSave(parsed.save))
        imported = true
      }
      return parsed
    },
  }
}
