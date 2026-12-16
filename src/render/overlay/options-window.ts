import type { Game } from '../../core/game'
import { serializeSave } from '../../core/save'
import type { SaveStore } from '../../persistence/save-store'
import { button, el } from './dom'
import { createImportField } from './import-field'
import { createRatesField } from './rates-field'
import { claimSlot, slotClass } from './window-slots'

export interface OptionsWindow {
  toggle(): void
}

/** 「最後存檔」顯示每秒重讀一次，讓自動存檔寫入後視窗開著也會更新。 */
const refreshMs = 1000

function lastSavedText(store: SaveStore): string {
  const stored = store.load()
  if (stored.status === 'empty') return '尚未存檔'
  if (stored.status === 'rejected') return '存檔無法讀取'
  return new Date(stored.save.savedAt).toLocaleString('zh-TW', { hour12: false })
}

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = el('a', { href: url, download: filename })
  link.click()
  URL.revokeObjectURL(url)
}

/** 選項視窗：顯示最後存檔時間、調整倍率、切換休閒模式與靜音，匯出目前進度成 JSON 檔、匯入 JSON 檔還原。 */
export function createOptionsWindow(root: HTMLElement, game: Game, store: SaveStore, now: () => Date = () => new Date()): OptionsWindow {
  let panel: HTMLElement | null = null
  let timer = 0

  function close() {
    clearInterval(timer)
    panel?.remove()
    panel = null
  }

  function open() {
    const lastSaved = el('dd', { 'data-testid': 'last-saved' })
    const message = el('p', { class: 'message', role: 'status' })
    const refresh = () => {
      const text = lastSavedText(store)
      if (lastSaved.textContent !== text) lastSaved.textContent = text
    }

    const exportSave = button('匯出存檔', '匯出存檔', () => {
      const save = game.save(now())
      if (!save) {
        message.textContent = '還沒有建立角色，沒有存檔可以匯出'
        return
      }
      download(`ember-realm-${save.savedAt.slice(0, 10)}.json`, serializeSave(save))
      message.textContent = '已匯出存檔'
    })

    const casual = el('input', { type: 'checkbox', 'aria-label': '休閒模式' })
    casual.checked = game.snapshot().casualMode
    casual.addEventListener('change', () => {
      game.dispatch({ type: 'set-casual-mode', enabled: casual.checked })
      casual.checked = game.snapshot().casualMode
    })

    const muted = el('input', { type: 'checkbox', 'aria-label': '靜音' })
    muted.checked = game.snapshot().muted
    muted.addEventListener('change', () => {
      game.dispatch({ type: 'set-muted', muted: muted.checked })
      muted.checked = game.snapshot().muted
    })

    const legacyText = store.legacyText()
    const exportLegacy = legacyText === null ? [] : [button('匯出舊版存檔', '匯出舊版存檔', () => download('ember-realm-legacy.json', legacyText))]

    refresh()
    timer = window.setInterval(refresh, refreshMs)
    panel = el(
      'section',
      { class: `window options-window ${slotClass('left')}`, role: 'dialog', 'aria-label': '選項' },
      el('header', {}, el('h2', {}, '選項'), button('×', '關閉', close)),
      el('dl', { class: 'info' }, el('dt', {}, '最後存檔'), lastSaved),
      createRatesField(game, message),
      el('label', { class: 'toggle-field' }, casual, '休閒模式：死亡只扣經驗，不降級、不掉裝備'),
      el('label', { class: 'toggle-field' }, muted, '靜音：關閉音效與背景音樂（快捷鍵 M）'),
      message,
      el('div', { class: 'actions' }, exportSave, ...exportLegacy),
      createImportField(store, message),
    )
    claimSlot(root, 'left', close)
    root.append(panel)
  }

  return { toggle: () => (panel ? close() : open()) }
}
