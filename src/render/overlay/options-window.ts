import { reducedFieldMotion, setFullFieldMotion, showMotionOption } from '../field-motion'
import { currentLayout, keyLabels, layouts, saveLayout, type Layout } from '../classic-keys'
import type { Game } from '../../core/game'
import type { SaveStore } from '../../persistence/save-store'
import { button, el } from './dom'
import { createImportField, downloadSave } from './import-field'
import { windowHeader } from './live-window'
import { createRatesField } from './rates-field'
import { claimSlot, slotClass } from './window-slots'

export interface OptionsWindow {
  toggle(): void
}

function bindingField() {
  const select = el('select', { 'aria-label': '快捷鍵配置', 'aria-describedby': 'binding-hint' },
    ...Object.entries(layouts).map(([value, name]) => el('option', { value }, name)))
  select.value = currentLayout()
  const hint = el('p', { id: 'binding-hint', class: 'hint', 'aria-live': 'polite' })
  function describe(saved: boolean) {
    const [first, second, skills, pickup, ...slots] = keyLabels()
    const numbers = currentLayout() !== 'function'
    hint.replaceChildren(
      `選頁 ${first}／${second}　技能 ${skills}　撿取 ${pickup}`, el('br'),
      '快捷格 ' + (numbers ? slots.join(' ') : 'F5–F12 或 1–8'))
    if (numbers) hint.append(el('br'), '+ 可直接按 = 或 Shift + =')
    if (!saved) hint.append(el('br'), '瀏覽器無法記住配置，僅本次遊戲有效。')
  }
  describe(true)
  select.onchange = () => describe(saveLayout(select.value as Layout))
  return [el('label', { class: 'toggle-field' }, '快捷鍵配置', select), hint]
}

const section = (title: string, ...rows: (HTMLElement | string)[]) =>
  el('div', { class: 'option-group', role: 'group', 'aria-label': title }, el('h3', {}, title), ...rows)

/** 「最後存檔」顯示每秒重讀一次，讓自動存檔寫入後視窗開著也會更新。 */
const refreshMs = 1000

function lastSavedText(store: SaveStore, name: string | undefined): string {
  const saved = store.roster().find(save => save.character.name.trim() === name?.trim())
  if (!saved) return '尚未存檔'
  return new Date(saved.savedAt).toLocaleString('zh-TW', { hour12: false })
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
    const name = game.snapshot().character?.name
    const current = () => game.save(now())
    const refresh = () => {
      const text = lastSavedText(store, name)
      if (lastSaved.textContent !== text) lastSaved.textContent = text
    }

    const returnToSelection = button('儲存並返回選角', '儲存並返回選角', () => {
      const save = current()
      if (!save || store.write(save) === false) {
        message.textContent = '無法儲存進度，未返回選角'
        return
      }
      close()
      location.reload()
    })

    const exportSave = button('匯出存檔', '匯出存檔', () => {
      const save = current()
      if (!save) {
        message.textContent = '還沒有建立角色，沒有存檔可以匯出'
        return
      }
      try {
        downloadSave(`ember-realm-${save.savedAt.slice(0, 10)}.json`, store.exportText(save))
        message.textContent = '已匯出存檔'
      } catch {
        message.textContent = '無法匯出存檔，請重試'
      }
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

    const fullMotion = el('input', { type: 'checkbox', 'aria-label': '完整角色動作' })
    fullMotion.checked = !reducedFieldMotion()
    fullMotion.onchange = () => setFullFieldMotion(fullMotion.checked)

    const legacyText = store.legacyText()
    const exportLegacy = legacyText === null ? [] : [button('匯出舊版存檔', '匯出舊版存檔', () => downloadSave('ember-realm-legacy.json', legacyText))]

    refresh()
    timer = window.setInterval(refresh, refreshMs)
    panel = el(
      'section',
      { class: `window desk-window options-window ${slotClass('left')}`, role: 'dialog', 'aria-label': '選項' },
      windowHeader('選項', close),
      el('div', { class: 'desk-pane' },
        section('存檔',
          el('dl', { class: 'info' }, el('dt', {}, '最後存檔'), lastSaved),
          el('div', { class: 'actions' }, returnToSelection, exportSave, createImportField(store, message, { current }), ...exportLegacy)),
        section('操作', ...bindingField()),
        section('倍率', createRatesField(game, message)),
        section('遊玩',
          el('label', { class: 'toggle-field' }, casual, '休閒模式：死亡只扣經驗，不降級、不掉裝備'),
          el('label', { class: 'toggle-field' }, muted, '靜音：關閉音效與背景音樂（快捷鍵 M）'),
          ...(showMotionOption() ? [el('label', { class: 'toggle-field' }, fullMotion, '完整角色動作（本次遊戲不減少動態）')] : []))),
      message,
    )
    claimSlot(root, 'left', close)
    root.append(panel)
  }

  return { toggle: () => (panel ? close() : open()) }
}
