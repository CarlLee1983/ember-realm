import { createAppearancePicker, detailRows } from './class-picker'
import { characterRules, checkCreation, creationCap, mapAttributes, type Attributes } from '../../core/character'
import type { Game } from '../../core/game'
import type { SaveStore } from '../../persistence/save-store'
import { createImportField } from './import-field'
import { unreadableNotice, type UnreadableSave } from './create-screen'
import { createAllocator, type Allocator } from './allocator'
import { el, button } from './dom'
import { skillName } from './item-parts'
import { rejectMessages } from './labels'
import './forge-create.css'

const recommendations: Record<string, Attributes> = {
  warden: { str: 4, dex: 2, con: 2, int: 2, spi: 2 },
  ashhunter: { str: 2, dex: 4, con: 2, int: 2, spi: 2 },
  flamespeaker: { str: 0, dex: 2, con: 2, int: 6, spi: 6 },
  smokewalker: { str: 4, dex: 4, con: 2, int: 2, spi: 2 },
  bladedancer: { str: 5, dex: 4, con: 5, int: 0, spi: 0 },
  lampbearer: { str: 3, dex: 2, con: 3, int: 4, spi: 3 },
}

function mark(id: string) {
  return el('img', { alt: '', src: '/detail/emblems/' + id + '.png' })
}

export function mountForgeCreate(root: HTMLElement, game: Game, store: SaveStore, unreadable?: UnreadableSave) {
  const names = new Set(store.roster().map(save => save.character.name.trim()))
  let classId = Object.keys(game.classes)[0]
  const appearance = createAppearancePicker(classId)
  let allocator: Allocator
  const drafts = new Map<string, Attributes>()
  const input = el('input', { name: 'name', type: 'text', placeholder: `請輸入 1 至 ${characterRules.nameMaxLength} 個字`, autocomplete: 'off', spellcheck: 'false' })
  const message = el('p', { role: 'status' })
  const replacement = unreadable?.backup === 'needs-confirmation'
    ? el('input', { type: 'checkbox', 'aria-label': '取代已保留的舊版存檔' })
    : null
  let ready = false
  const enter = el('button', { type: 'submit', 'aria-label': '進入世界', 'aria-description': '正在載入地圖與角色' }, '載入中…')
  const pendingImport = el('span', { class: 'file-field', role: 'button', 'aria-disabled': 'true' }, '匯入存檔')
  const preview = el('article', { 'data-testid': 'class-detail' })
  const grid = el('div', { class: 'allocation' })
  const choices = Object.entries(game.classes).map(([id, def]) => {
    const item = button('', def.name + ' ' + def.role, () => {
      drafts.set(classId, allocator.points())
      classId = id
      select()
    })
    item.dataset.testid = 'class-' + id
    item.append(mark(id), el('span', {}, el('strong', {}, def.name), el('small', {}, def.role)))
    return { id, item }
  })
  const recommend = button('推薦配點', '推薦配點', () => allocate(recommendations[classId]))
  const clear = button('重置', '重置配點', () => allocate())
  const form = el('form', {},
    el('div', { class: 'creation-header' },
      ...(names.size ? [button('返回選角', '返回選角', () => {
        // 換頁前先移除表單，讓尚未完成的匯入立即失效。
        screen.replaceChildren(el('p', { role: 'status' }, '正在返回選角…'))
        location.reload()
      })] : []),
      el('h2', {}, '建立角色'),
      pendingImport,
    ),
    ...(unreadable ? [el('div', { class: 'save-notice' },
      el('p', { role: 'alert' }, unreadableNotice(unreadable)),
      ...(replacement ? [el('label', {}, replacement, '取代已保留的舊版存檔')] : []),
    )] : []),
    el('div', { class: 'ledger' },
      el('div', { class: 'roster' }, el('h3', {}, '選擇職業'), ...choices.map(choice => choice.item)),
      preview,
      el('div', { class: 'traits' }, el('div', { class: 'tools' }, el('h3', {}, '分配屬性'), clear, recommend), grid),
    ),
    el('footer', {}, el('label', {}, '角色名稱', input), appearance.element, message, enter),
  )
  const screen = el('section', { class: 'forge-entry', role: 'dialog', 'aria-label': '建立角色' }, form)
  function refresh() {
    const reason = checkCreation(input.value, classId, allocator.points(), game.classes)
    const duplicate = names.has(input.value.trim())
    const awaitingReplacement = replacement !== null && !replacement.checked
    enter.disabled = !ready || duplicate || reason !== null || awaitingReplacement
    clear.disabled = allocator.remaining() === game.classes[classId].creation.points
    if (!input.value) message.textContent = '請先為角色命名'
    else if (reason === 'invalid-name') message.textContent = rejectMessages[reason]
    else if (duplicate) message.textContent = '角色名稱已使用，請改用其他名稱'
    else if (allocator.remaining()) message.textContent = `還有 ${allocator.remaining()} 點屬性尚未分配`
    else if (reason) message.textContent = rejectMessages[reason]
    else if (awaitingReplacement) message.textContent = '尚未確認是否取代舊檔'
    else if (!ready) message.textContent = '已完成配點，正在載入地圖'
    else message.textContent = `${game.classes[classId].name}已準備就緒`
  }
  function allocate(initial = mapAttributes(() => 0)) {
    const def = game.classes[classId]
    allocator = createAllocator({
      base: def.attributes, level: characterRules.startingLevel, classDef: def, budget: def.creation.points,
      capOf: key => creationCap(def, key), editable: true, remainingLabel: '剩餘點數', initial, onChange: refresh,
    })
    grid.replaceChildren(allocator.element)
    refresh()
  }
  function select() {
    for (const { id, item } of choices) item.setAttribute('aria-pressed', String(id === classId))
    const def = game.classes[classId]
    const [,hp,mp,arms,armor]=detailRows(def,game)
    const lodestar = el('div',{class:'class-details','aria-label':'職業成長與裝備'},
      el('div',{},el('span',{},hp[0]),hp[1],el('span',{},mp[0]),mp[1]),
      el('div',{},el('span',{},arms[0]),arms[1]),
      el('div',{},el('span',{},armor[0]),armor[1]))
    appearance.show(classId)
    preview.replaceChildren(
      appearance.image, el('h3', {}, def.name), el('small', { 'data-testid': 'class-tags' }, def.tags.join('　')),
      el('p', { 'data-testid': 'class-summary' }, def.summary), lodestar,
      el('div', { class: 'skills' }, '起手技能', ...def.skills.filter(s => s.starter).map(s => skillName(s.skillId, game.skills[s.skillId].name))),
    )
    allocate(drafts.get(classId))
  }
  replacement?.addEventListener('change', refresh)
  input.addEventListener('input', refresh)
  form.addEventListener('submit', e => {
    e.preventDefault()
    if (!form.isConnected) return
    refresh()
    if (enter.disabled) return
    if (replacement && (!replacement.checked || !store.replaceLegacy())) return
    const result = game.dispatch({ type: 'create-character', name: input.value, classId, gender: appearance.gender(), points: allocator.points() })
    if (result.ok) screen.remove()
    else message.textContent = rejectMessages[result.reason]
  })
  select()
  root.append(screen)
  input.focus({ preventScroll: true })
  return {
    update(value: number) {
      enter.textContent = value < 100 ? `載入 ${value}%` : '準備入場…'
    },
    ready() {
      ready = true
      enter.textContent = '進入世界'
      enter.removeAttribute('aria-description')
      pendingImport.replaceWith(createImportField(store, message, { replacement }))
      refresh()
    },
  }
}
