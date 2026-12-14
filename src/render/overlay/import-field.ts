import type { SaveStore } from '../../persistence/save-store'
import { el } from './dom'
import { describeSaveRejection } from './labels'

/** 匯入存檔檔案的欄位；成功就重新載入頁面，被拒時把原因寫進 message，現有存檔不動。 */
export function createImportField(store: SaveStore, message: HTMLElement): HTMLElement {
  const input = el('input', { type: 'file', accept: '.json,application/json', 'aria-label': '匯入存檔' })
  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    if (!file) return
    const result = store.importText(await file.text())
    input.value = ''
    if (!result.ok) {
      message.textContent = describeSaveRejection(result.reason, result.detail)
      return
    }
    message.textContent = '匯入成功，重新載入遊戲'
    location.reload()
  })
  return el('label', { class: 'file-field' }, '匯入存檔', input)
}
