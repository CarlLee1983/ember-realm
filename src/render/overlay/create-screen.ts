import { characterRules, checkCreation, mapAttributes } from '../../core/character'
import type { Game } from '../../core/game'
import type { SaveRejection } from '../../core/save'
import type { SaveStore } from '../../persistence/save-store'
import { createAllocator } from './allocator'
import { el } from './dom'
import { createImportField } from './import-field'
import { describeSaveRejection, rejectMessages } from './labels'

/** 啟動時讀不出來的舊存檔；已備份，畫面要告訴玩家。 */
export interface UnreadableSave {
  readonly reason: SaveRejection
  readonly detail?: string
}

/** 建角畫面；名稱用 DOM input，中文輸入法（IME）才能正常組字。 */
export function mountCreateScreen(root: HTMLElement, game: Game, store: SaveStore, unreadable?: UnreadableSave): void {
  const input = el('input', { name: 'name', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: '劍士的名字' })
  const message = el('p', { class: 'message', role: 'status' })
  const confirm = el('button', { type: 'submit' }, '確認')

  const allocator = createAllocator({
    base: mapAttributes(() => characterRules.baseAttribute),
    level: characterRules.startingLevel,
    budget: characterRules.initialPoints,
    maxPerAttribute: characterRules.attributeCap,
    editable: true,
    remainingLabel: '剩餘點數',
    onChange: refresh,
  })

  function refresh() {
    const reason = checkCreation(input.value, allocator.points())
    confirm.disabled = reason !== null
    message.textContent = reason ? rejectMessages[reason] : ''
  }

  const form = el(
    'form',
    {},
    el('label', { class: 'name-field' }, '名稱', input),
    allocator.element,
    message,
    el('div', { class: 'actions' }, confirm),
  )
  const scrim = el(
    'div',
    { class: 'scrim' },
    el(
      'section',
      { class: 'window', role: 'dialog', 'aria-modal': 'true', 'aria-label': '建立角色' },
      el('h2', {}, '建立劍士'),
      ...(unreadable
        ? [el('p', { class: 'message', role: 'alert' }, `舊存檔無法讀取（${describeSaveRejection(unreadable.reason, unreadable.detail)}），已備份原檔，這次從新角色開始`)]
        : []),
      form,
      createImportField(store, message),
    ),
  )
  input.addEventListener('input', refresh)
  form.addEventListener('submit', event => {
    event.preventDefault()
    const result = game.dispatch({ type: 'create-character', name: input.value, points: allocator.points() })
    if (result.ok) scrim.remove()
    else message.textContent = rejectMessages[result.reason]
  })

  refresh()
  root.append(scrim)
  input.focus()
}
