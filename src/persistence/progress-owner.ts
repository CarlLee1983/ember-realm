import { createImportField, downloadSave } from '../render/overlay/import-field'
import { autosaveIntervalMs, type Autosave } from './autosave'
import { copyPreviousProgress, corruptBackupKey, legacyBackupKey, previousSaveKey, rosterStorageKey, saveStorageKey, writeConfirmedImport, type SaveStore, type StorageLike } from './save-store'

function quotaExceeded(error: unknown) {
  return error instanceof DOMException && error.name === 'QuotaExceededError'
}

type Recovery = { text: string; pending: boolean }

function showStopped(message: string, recovery?: Recovery, restore?: SaveStore) {
  const dialog = document.createElement('dialog')
  dialog.style.cssText = 'max-width:min(26rem,80vw);background:#211a14;color:#ffe8b9;border:1px solid #b78c4f;padding:1.5rem;line-height:1.7'
  const alert = document.createElement('p')
  alert.setAttribute('role', 'alert')
  alert.textContent = message
  const reload = document.createElement('button')
  reload.textContent = '重新載入'
  reload.style.cssText = 'font:inherit;padding:.3rem 1rem;cursor:pointer'
  reload.onclick = () => location.reload()
  dialog.oncancel = event => event.preventDefault()
  dialog.append(alert)
  if (recovery) {
    const download = document.createElement('button')
    download.style.cssText = reload.style.cssText
    download.textContent = recovery.pending ? '匯出未存進度' : '匯出原檔'
    download.onclick = () => downloadSave(recovery.pending ? 'ember-realm-unsaved.json' : 'ember-realm-original.json', recovery.text)
    dialog.append(download)
  }
  if (restore) {
    const status = document.createElement('p')
    status.setAttribute('role', 'status')
    dialog.append(createImportField(restore, status, {}), status)
  }
  dialog.append(reload)
  document.body.append(dialog)
  dialog.showModal()
}

/** 復原期間繼續持有鎖。只有驗證完成的全檔匯入可以取代損壞的名冊。 */
export function mountRosterRecovery(store: SaveStore, text: string) {
  showStopped('角色名冊損壞或版本不相容，遊戲已暫停。請先匯出原檔，再匯入完整備份復原所有角色和共用倉庫。', { text, pending: false }, store)
}

/** 從首次讀檔到最後一次同步存檔，都在同一把鎖內。恢復快取頁面時丟棄整個舊局。 */
export function beginAdventure(boot: (storage: StorageLike, activate: (autosave: Autosave) => void, fail: (error: unknown) => void) => void): void {
  let stopped = false
  let autosave: Autosave | undefined
  let release: (() => void) | undefined
  let timer: number | undefined

  function stop(message?: string, recovery?: Recovery) {
    if (stopped) return
    stopped = true
    window.clearInterval(timer)
    release?.()
    if (message) showStopped(message, recovery)
  }

  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload()
  })
  window.addEventListener('pagehide', () => {
    try {
      if (!stopped) autosave?.persist()
    } finally {
      stop()
    }
  })

  function pendingRecovery(): Recovery | undefined {
    const text = autosave?.recoveryText()
    if (text) return { text, pending: true }
  }

  function storageFailed(error: unknown, recovery = pendingRecovery()) {
    if (!recovery && quotaExceeded(error)) {
      const raw = localStorage.getItem(rosterStorageKey) ?? localStorage.getItem(saveStorageKey) ?? localStorage.getItem(previousSaveKey)
      if (raw !== null) recovery = { text: raw, pending: false }
    }
    stop(quotaExceeded(error)
      ? '儲存空間不足，遊戲已暫停。請先匯出檔案，清出空間後再重新載入。'
      : '無法使用本機儲存空間。請允許網站儲存資料後重新載入，尚未存下的進度將會失去。', recovery)
    // 首次讀檔或備份失敗時中止啟動，不能當成空白存檔。
    if (!autosave) throw error
  }

  const unavailable = '無法鎖定存檔。請使用支援分頁鎖定的瀏覽器，以 HTTPS 或 localhost 開啟遊戲。'
  function fail(error: unknown) {
    if (!stopped) {
      stop(release ? '遊戲啟動失敗，已停止存檔。請重新載入。' : unavailable)
      console.error(error)
    }
  }

  async function start() {
    if (!navigator.locks) return stop(unavailable)
    await navigator.locks.request(saveStorageKey, { ifAvailable: true }, lock => {
      if (stopped) return
      if (!lock) return stop('另一個分頁正在使用這份存檔。請先關閉該分頁，再重新載入。')
      const held = new Promise<void>(resolve => { release = resolve })
      try {
        copyPreviousProgress(localStorage)
      } catch (error) {
        storageFailed(error)
        return
      }
      // 只監看新版欄位，舊程式定時寫入自己的存檔不會中斷本局。
      const expected = new Map<string, string | null>()
      function checkForChanges() {
        if (stopped) return
        for (const [key, text] of expected) {
          if (localStorage.getItem(key) !== text) {
            stop('存檔已變更，本分頁已停止寫入。請重新載入以讀取最新進度。',
              deferred ? { text: deferred.text, pending: false } : pendingRecovery())
            return
          }
        }
      }
      // 搬移時新舊主檔已各有一份。若第三份超額，先用相同的舊主檔作備份，
      // 等較小的新角色存檔騰出容量，再立刻補寫獨立備份。
      let deferred: { key: string; text: string } | undefined
      function deferBackup(error: unknown, key: string, text: string, kept: string | null) {
        if (!quotaExceeded(error) || localStorage.getItem(key) !== kept ||
            localStorage.getItem(previousSaveKey) !== text || localStorage.getItem(saveStorageKey) !== text) return false
        expected.set(key, kept)
        deferred = { key, text }
        return true
      }
      boot({
        oversized(text) {
          stop('進度超過 5 MiB，遊戲已暫停。本機仍保留上次存檔。可匯出未存進度供手動救援，過大的檔案無法直接匯入。', { text, pending: true })
        },
        getItem(key) {
          if (stopped) return null
          try {
            const text = localStorage.getItem(key)
            if (!expected.has(key)) expected.set(key, text)
            return deferred?.key === key ? deferred.text : text
          } catch (error) {
            storageFailed(error)
            return null
          }
        },
        writeConfirmedImport(conflict, text) {
          try {
            checkForChanges()
            if (stopped) return false
            const saved = writeConfirmedImport(localStorage, conflict, text, error => {
              if (conflict.target === rosterStorageKey || !deferBackup(error, legacyBackupKey, conflict.original, conflict.kept)) throw error
              return this.setItem(saveStorageKey, text) !== false
            })
            if (!saved) {
              stop('存檔已變更，匯入未完成。請重新載入。')
              return false
            }
            expected.set(legacyBackupKey, conflict.original)
            expected.set(conflict.target ?? saveStorageKey, text)
            return true
          } catch (error) {
            // 即使瀏覽器連回復備份都拒絕，仍能匯出被取代前的那一份。
            storageFailed(error, { text: conflict.kept, pending: false })
            return false
          }
        },
        setItem(key, value, confirmedLegacy = false) {
          if (stopped) return false
          try {
            checkForChanges()
            if (stopped) return false
            if (deferred && localStorage.getItem(previousSaveKey) !== deferred.text) {
              stop('上版存檔已變更，原檔仍保留在本版。請重新載入。', { text: deferred.text, pending: false })
              return false
            }
            // 名冊另有主鍵，不會釋出單角主檔的空間。先確保舊檔確實可匯出，再提交名冊。
            if (deferred && key === rosterStorageKey) {
              localStorage.setItem(deferred.key, deferred.text)
              expected.set(deferred.key, deferred.text)
              checkForChanges()
              if (stopped) return false
              deferred = undefined
            }
            try {
              localStorage.setItem(key, value)
            } catch (error) {
              if (!autosave && (key === corruptBackupKey || key === legacyBackupKey) &&
                  deferBackup(error, key, value, null)) return
              if (confirmedLegacy && key === legacyBackupKey &&
                  deferBackup(error, key, value, expected.get(key) ?? null)) return
              throw error
            }
            expected.set(key, value)
            if (deferred && key === saveStorageKey) {
              try {
                if (localStorage.getItem(deferred.key) !== expected.get(deferred.key)) {
                  throw new Error('保留的備份已變更')
                }
                localStorage.setItem(deferred.key, deferred.text)
              } catch (error) {
                // 新檔仍過大時還原剛換下的原文。若有外部變更，絕不覆寫。
                if (localStorage.getItem(key) === value) localStorage.setItem(key, deferred.text)
                throw error
              }
              expected.set(deferred.key, deferred.text)
              deferred = undefined
            }
          } catch (error) {
            // 失敗的寫入可能是另一個角色的匯入檔，救援只取目前這一局。
            storageFailed(error)
            return false
          }
        },
        canAdvance: () => !stopped && !document.hidden,
      }, active => {
        checkForChanges()
        if (stopped || autosave) throw new Error('無法啟用此角色')
        autosave = active
        timer = window.setInterval(() => {
          if (!stopped && !document.hidden) autosave?.persist()
        }, autosaveIntervalMs)
      }, fail)
      window.addEventListener('storage', () => {
        try {
          checkForChanges()
        } catch (error) {
          storageFailed(error)
        }
      })
      document.addEventListener('visibilitychange', () => {
        if (!stopped && document.hidden) autosave?.persist()
      })
      return held
    })
  }
  void start().catch(fail)
}
