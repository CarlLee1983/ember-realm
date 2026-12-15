import { characterRules, checkCreation, creationCap, isValidName, mapAttributes, type Attributes } from '../../core/character'
import type { ClassDef } from '../../data/classes'
import type { Game } from '../../core/game'
import type { SaveRejection } from '../../core/save'
import type { BackupOutcome, SaveStore } from '../../persistence/save-store'
import { createAllocator, type Allocator } from './allocator'
import { createClassPicker } from './class-picker'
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

/** 建角畫面分三步：名稱、職業、配點；每一步都能退回上一步，確認時才一次送出建角指令。名稱用 DOM input，中文輸入法（IME）才能正常組字。 */
export function mountCreateScreen(root: HTMLElement, game: Game, store: SaveStore, unreadable?: UnreadableSave): void {
  const classIds = Object.keys(game.classes)
  const firstClassId = classIds[0]
  if (firstClassId === undefined) throw new Error('職業資料是空的')
  let classId = firstClassId
  let allocator: Allocator | null = null
  let lastPoints: { readonly classId: string; readonly points: Attributes } | null = null

  const input = el('input', { name: 'name', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: '角色的名字' })
  const needsReplaceConfirm = unreadable?.backup === 'needs-confirmation'
  const replaceConfirm = el('input', { type: 'checkbox', 'aria-label': '取代已保留的舊版存檔' })
  const message = el('p', { class: 'message', role: 'status' })
  const back = el('button', { type: 'button' }, '上一步')
  const next = el('button', { type: 'submit' }, '下一步')
  const stage = el('div', { class: 'stage' })
  const title = el('h2', {})
  let step: 'name' | 'class' | 'points' = 'name'

  function classDef(): ClassDef {
    const found = game.classes[classId]
    if (!found) throw new Error(`職業資料沒有：${classId}`)
    return found
  }

  /** 每一步只擋這一步管的事；整組檢查在最後一步（與核心同一份 checkCreation）。 */
  function rejection() {
    if (step === 'name') return isValidName(input.value) ? null : ('invalid-name' as const)
    if (step === 'class') return null
    return checkCreation(input.value, classId, allocator?.points() ?? mapAttributes(() => 0), game.classes)
  }

  function refresh() {
    const reason = rejection()
    next.disabled = reason !== null || (needsReplaceConfirm && step === 'points' && !replaceConfirm.checked)
    message.textContent = reason && input.value !== '' ? rejectMessages[reason] : ''
  }

  function render() {
    back.hidden = step === 'name'
    next.textContent = step === 'points' ? '確認' : '下一步'
    if (step === 'name') {
      title.textContent = '建立角色：取名字'
      stage.replaceChildren(el('label', { class: 'name-field' }, '名稱', input))
    } else if (step === 'class') {
      title.textContent = '建立角色：選職業'
      stage.replaceChildren(
        createClassPicker(game, classId, picked => {
          classId = picked
        }).element,
      )
    } else {
      const chosen = classDef()
      title.textContent = `建立${chosen.name}：分配屬性`
      const reuse = lastPoints?.classId === classId ? lastPoints.points : undefined
      allocator = createAllocator({
        base: chosen.attributes,
        level: characterRules.startingLevel,
        classDef: chosen,
        budget: chosen.creation.points,
        capOf: key => creationCap(chosen, key),
        editable: true,
        remainingLabel: '剩餘點數',
        initial: reuse,
        onChange: refresh,
      })
      stage.replaceChildren(
        allocator.element,
        ...(needsReplaceConfirm ? [el('label', { class: 'toggle-field' }, replaceConfirm, '取代已保留的舊版存檔')] : []),
      )
    }
    refresh()
  }

  function go(to: typeof step) {
    if (step === 'points' && allocator) lastPoints = { classId, points: allocator.points() }
    step = to
    render()
  }

  const form = el('form', {}, stage, message, el('div', { class: 'actions' }, back, next))
  const scrim = el(
    'div',
    { class: 'scrim' },
    el(
      'section',
      { class: 'window create-window', role: 'dialog', 'aria-modal': 'true', 'aria-label': '建立角色' },
      title,
      ...(unreadable ? [el('p', { class: 'message', role: 'alert' }, unreadableNotice(unreadable))] : []),
      form,
      createImportField(store, message),
    ),
  )
  input.addEventListener('input', refresh)
  replaceConfirm.addEventListener('change', refresh)
  back.addEventListener('click', () => go(step === 'points' ? 'class' : 'name'))
  form.addEventListener('submit', event => {
    event.preventDefault()
    if (step === 'name') return go('class')
    if (step === 'class') return go('points')
    if (needsReplaceConfirm) store.replaceLegacy()
    const result = game.dispatch({ type: 'create-character', classId, name: input.value, points: allocator?.points() ?? mapAttributes(() => 0) })
    if (result.ok) scrim.remove()
    else message.textContent = rejectMessages[result.reason]
  })

  render()
  root.append(scrim)
  input.focus()
}
