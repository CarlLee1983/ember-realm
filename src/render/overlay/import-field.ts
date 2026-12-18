import type { SaveData } from '../../core/save'
import { maxImportBytes, type SaveStore } from '../../persistence/save-store'
import { el } from './dom'
import { describeSaveRejection } from './labels'

export function downloadSave(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = el('a', { href: url, download: filename })
  link.click()
  URL.revokeObjectURL(url)
}

interface ImportOptions {
  replacement?: HTMLInputElement | null
  current?: () => SaveData | null
}

/** 匯入存檔檔案的欄位；成功就重新載入頁面，被拒時把原因寫進 message，現有存檔不動。 */
export function createImportField(store: SaveStore, message: HTMLElement, { replacement, current: currentSave }: ImportOptions): HTMLElement {
  const input = el('input', { type: 'file', accept: '.json,application/json', 'aria-label': '匯入存檔' })
  let selection = 0
  input.addEventListener('change', async () => {
    const current = ++selection
    const active = () => input.isConnected && current === selection
    const file = input.files?.[0]
    if (!file) return
    input.value = ''
    if (file.size > maxImportBytes) {
      message.textContent = '存檔超過 5 MiB，請選擇較小的檔案'
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      if (!active()) return
      message.textContent = '無法讀取檔案，請重新選擇存檔'
      return
    }
    if (!active()) return
    // 先驗證檔案，確定可匯入才詢問。新增角色途中沒有新存檔，仍需備份既有角色。
    let backupFailed = false
    const result = store.importText(text, replacement?.checked, corruptOriginal => {
      const prompt = corruptOriginal === undefined
        ? '匯入會取代目前的所有角色與共用倉庫。確認後將先下載目前進度的備份，再匯入新檔案。要繼續嗎？'
        : '匯入會取代目前無法讀取的角色名冊和共用倉庫。確認後將先下載原檔，再匯入新檔案。要繼續嗎？'
      if (!window.confirm(prompt)) return false
      try {
        if (corruptOriginal !== undefined) downloadSave('ember-realm-original.json', corruptOriginal)
        else downloadSave('ember-realm-before-import.json', store.exportText(currentSave?.() ?? undefined))
        return true
      } catch {
        backupFailed = true
        return false
      }
    })
    if (!result.ok) {
      if (result.reason === 'cancelled') {
        message.textContent = backupFailed ? '無法備份目前進度，已取消匯入' : '已取消匯入，原有進度不變'
        return
      }
      if (result.reason === 'needs-confirmation') {
        message.textContent = '請先確認取代已保留的舊版存檔，再匯入'
        return
      }
      message.textContent = result.reason === 'storage-error'
        ? '無法寫入存檔，匯入未完成'
        : describeSaveRejection(result.reason, result.detail)
      return
    }
    message.textContent = '匯入成功，重新載入遊戲'
    location.reload()
  })
  return el('label', { class: 'file-field' }, '匯入存檔', input)
}
