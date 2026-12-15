import { characterRules, checkCreation, creationCap } from '../../core/character'
import type { Game } from '../../core/game'
import type { SaveRejection } from '../../core/save'
import type { BackupOutcome, SaveStore } from '../../persistence/save-store'
import { createAllocator } from './allocator'
import { el } from './dom'
import { createImportField } from './import-field'
import { describeSaveRejection, rejectMessages } from './labels'

/** 啟動時讀不出來的舊存檔；已備份（或等玩家確認取代保留的那份），畫面要告訴玩家。 */
export interface UnreadableSave {
  readonly reason: SaveRejection
  readonly detail?: string
  readonly backup: BackupOutcome
}

const legacyNotice = '這是舊版存檔，原文已保留，可從選項視窗匯出'
const legacyConflictNotice = '這是舊版存檔；保留位置已經有另一份舊版存檔，確認取代後這份才會被保留，並從新角色開始'

function unreadableNotice({ reason, detail, backup }: UnreadableSave): string {
  if (reason !== 'unsupported-version') return `舊存檔無法讀取（${describeSaveRejection(reason, detail)}），已備份原檔，這次從新角色開始`
  return backup === 'copied' ? legacyNotice : legacyConflictNotice
}

/** 建角畫面；名稱用 DOM input，中文輸入法（IME）才能正常組字。 */
export function mountCreateScreen(root: HTMLElement, game: Game, store: SaveStore, unreadable?: UnreadableSave): void {
  const classDef = game.classes[characterRules.startingClassId]
  if (!classDef) throw new Error(`職業資料沒有：${characterRules.startingClassId}`)
  const input = el('input', { name: 'name', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: `${classDef.name}的名字` })
  const needsReplaceConfirm = unreadable?.backup === 'needs-confirmation'
  const replaceConfirm = el('input', { type: 'checkbox', 'aria-label': '取代已保留的舊版存檔' })
  const message = el('p', { class: 'message', role: 'status' })
  const confirm = el('button', { type: 'submit' }, '確認')

  const allocator = createAllocator({
    base: classDef.attributes,
    level: characterRules.startingLevel,
    classDef,
    budget: classDef.creation.points,
    capOf: key => creationCap(classDef, key),
    editable: true,
    remainingLabel: '剩餘點數',
    onChange: refresh,
  })

  function refresh() {
    const reason = checkCreation(input.value, allocator.points(), classDef)
    confirm.disabled = reason !== null || (needsReplaceConfirm && !replaceConfirm.checked)
    message.textContent = reason ? rejectMessages[reason] : ''
  }

  const form = el(
    'form',
    {},
    el('label', { class: 'name-field' }, '名稱', input),
    allocator.element,
    ...(needsReplaceConfirm ? [el('label', { class: 'toggle-field' }, replaceConfirm, '取代已保留的舊版存檔')] : []),
    message,
    el('div', { class: 'actions' }, confirm),
  )
  const scrim = el(
    'div',
    { class: 'scrim' },
    el(
      'section',
      { class: 'window', role: 'dialog', 'aria-modal': 'true', 'aria-label': '建立角色' },
      el('h2', {}, `建立${classDef.name}`),
      ...(unreadable ? [el('p', { class: 'message', role: 'alert' }, unreadableNotice(unreadable))] : []),
      form,
      createImportField(store, message),
    ),
  )
  input.addEventListener('input', refresh)
  replaceConfirm.addEventListener('change', refresh)
  form.addEventListener('submit', event => {
    event.preventDefault()
    if (needsReplaceConfirm) store.replaceLegacy()
    const result = game.dispatch({ type: 'create-character', name: input.value, points: allocator.points() })
    if (result.ok) scrim.remove()
    else message.textContent = rejectMessages[result.reason]
  })

  refresh()
  root.append(scrim)
  input.focus()
}
