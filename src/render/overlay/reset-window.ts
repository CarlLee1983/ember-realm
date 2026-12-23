import { attributeKeys, checkReset, deriveStats, mapAttributes, type AttributeKey, type Attributes } from '../../core/character'
import type { Game } from '../../core/game'
import { button, closeButton, el } from './dom'
import { attributeLabels, rejectMessages } from './labels'
import { createStatList, createThresholdHint } from './stat-preview'

export interface ResetWindow {
  open(): void
}

const total = (points: Attributes) => attributeKeys.reduce((sum, key) => sum + points[key], 0)

/**
 * 屬性重置的配點彈出層，比照建角畫面（衍生數值預覽、距下一個門檻的提示）：建角點數與其餘點數（升級點數加餘燼精華點數）
 * 兩池各自分配到五項屬性；其餘點數顯示成升級池與精華池兩個剩餘量，分配時先扣升級池（兩者在核心裡只受硬上限約束，效果相同）。
 * 按確認才送出 reset-attributes 指令，關掉不送、道具不消耗。
 */
export function createResetWindow(root: HTMLElement, game: Game): ResetWindow {
  let scrim: HTMLElement | null = null

  function close() {
    scrim?.remove()
    scrim = null
  }

  function open() {
    const { character } = game.snapshot()
    if (!character || scrim) return
    const classDef = game.classes[character.classId]
    if (!classDef) throw new Error(`職業資料沒有：${character.classId}`)
    const { reset } = character
    const state = character
    const stats = createStatList('reset-')
    let creation = mapAttributes(() => 0)
    let extra = mapAttributes(() => 0)
    let message = ''

    const section = el('section', { class: 'window reset-window', role: 'dialog', 'aria-modal': 'true', 'aria-label': '重置屬性' })
    scrim = el('div', { class: 'scrim' }, section)

    function change(pool: 'creation' | 'extra', key: AttributeKey, delta: number) {
      const next = (points: Attributes) => mapAttributes(other => points[other] + (other === key ? delta : 0))
      if (pool === 'creation') creation = next(creation)
      else extra = next(extra)
      message = ''
      render()
    }

    function confirm() {
      const result = game.dispatch({ type: 'reset-attributes', creation, extra })
      if (result.ok) close()
      else {
        message = rejectMessages[result.reason]
        render()
      }
    }

    function render() {
      const creationLeft = reset.creationPoints - total(creation)
      const extraSpent = total(extra)
      const levelLeft = Math.max(0, reset.levelPoints - extraSpent)
      const essenceLeft = reset.essencePoints - Math.max(0, extraSpent - reset.levelPoints)
      const extraLeft = reset.extraPoints - extraSpent
      const finalOf = (key: AttributeKey) => reset.base[key] + creation[key] + extra[key]
      const attributes = mapAttributes(finalOf)
      const rejected = checkReset(creation, extra, state, classDef)
      const rows = attributeKeys.map(key => {
        const hint = createThresholdHint(`reset-threshold-${key}`, classDef)
        hint.update(key, attributes)
        return el(
          'li',
          { 'data-testid': `reset-row-${key}` },
          el('span', { class: 'label' }, attributeLabels[key]),
          el('span', { class: 'value', 'data-testid': `reset-attribute-${key}` }, String(finalOf(key))),
          el('span', { class: 'label' }, '建角'),
          ...pair(creation[key] > 0, creationLeft > 0 && reset.base[key] + creation[key] < reset.creationCaps[key], '建角點', key, 'creation'),
          el('span', { class: 'label' }, '其餘'),
          ...pair(extra[key] > 0, extraLeft > 0 && finalOf(key) < reset.attributeCap, '其餘點', key, 'extra'),
          hint.element,
        )
      })
      stats.update(deriveStats(attributes, state.level, classDef))
      const confirmButton = button('確認重置', '確認重置屬性', confirm)
      confirmButton.disabled = rejected !== null
      section.replaceChildren(
        el('header', {}, el('h2', {}, '重置屬性'), closeButton(close)),
        el(
          'p',
          { class: 'remaining' },
          '建角點數剩餘 ',
          el('span', { 'data-testid': 'reset-creation-remaining' }, String(creationLeft)),
          '；升級點數剩餘 ',
          el('span', { 'data-testid': 'reset-level-remaining' }, String(levelLeft)),
          '；餘燼精華點數剩餘 ',
          el('span', { 'data-testid': 'reset-essence-remaining' }, String(essenceLeft)),
        ),
        el('ul', { class: 'attributes' }, ...rows),
        stats.element,
        el('p', { class: 'message', role: 'status' }, message || (rejected ? rejectMessages[rejected] : '')),
        el('div', { class: 'actions' }, button('取消', '取消重置', close), confirmButton),
      )
    }

    function pair(canMinus: boolean, canPlus: boolean, pool: string, key: AttributeKey, target: 'creation' | 'extra'): HTMLButtonElement[] {
      const minus = button('−', `減少${attributeLabels[key]}的${pool}`, () => change(target, key, -1))
      const plus = button('+', `增加${attributeLabels[key]}的${pool}`, () => change(target, key, 1))
      minus.disabled = !canMinus
      plus.disabled = !canPlus
      return [minus, plus]
    }

    render()
    root.append(scrim)
  }

  return { open }
}
