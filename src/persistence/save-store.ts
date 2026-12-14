import { parseSaveText, serializeSave, type SaveData, type SaveRejection } from '../core/save'

/** localStorage 的最小介面；測試傳記憶體版，正式用 window.localStorage。 */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const saveStorageKey = 'ember-realm:save'
/** 啟動時讀不出來的存檔會原文複製到這裡，之後自動存檔蓋掉主存檔也不會丟。 */
export const corruptBackupKey = `${saveStorageKey}.corrupt`

export type StoredSave =
  | { readonly status: 'empty' }
  | { readonly status: 'found'; readonly save: SaveData }
  | { readonly status: 'rejected'; readonly reason: SaveRejection; readonly detail?: string }

export type ImportResult =
  | { readonly ok: true; readonly save: SaveData }
  | { readonly ok: false; readonly reason: SaveRejection; readonly detail?: string }

export interface SaveStore {
  load(): StoredSave
  /** 匯入成功之後就不再寫入：頁面即將重新載入，舊局的狀態不能蓋掉剛匯入的存檔。 */
  write(save: SaveData): void
  /** 把主存檔的原文複製到備份欄位；主存檔不動。沒有存檔時什麼都不做。 */
  backUpRaw(): void
  /** 匯入存檔文字：驗證通過才覆蓋現有存檔；被拒時儲存空間完全不動。 */
  importText(text: string): ImportResult
}

export function createSaveStore(storage: StorageLike): SaveStore {
  let imported = false
  return {
    load() {
      const text = storage.getItem(saveStorageKey)
      if (text === null) return { status: 'empty' }
      const parsed = parseSaveText(text)
      return parsed.ok ? { status: 'found', save: parsed.save } : { status: 'rejected', reason: parsed.reason, detail: parsed.detail }
    },
    backUpRaw() {
      const text = storage.getItem(saveStorageKey)
      if (text !== null) storage.setItem(corruptBackupKey, text)
    },
    write(save) {
      if (!imported) storage.setItem(saveStorageKey, serializeSave(save))
    },
    importText(text) {
      const parsed = parseSaveText(text)
      if (parsed.ok) {
        storage.setItem(saveStorageKey, serializeSave(parsed.save))
        imported = true
      }
      return parsed
    },
  }
}
