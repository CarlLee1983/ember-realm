import { enhanceIcon } from '../icon-detail'
import type { Game } from '../../core/game'
import { selectableForms, type SelectableForm } from '../../core/forms'
import { formStyles } from '../../data/forms'
import { weaponSlotId } from '../../data/equipment'
import { describeForm } from '../form-text'
import { button, el } from './dom'
import { rejectMessages } from './labels'
import { claimSlot, slotClass } from './window-slots'
import './form-window.css'

export interface FormWindow {
  open(scrollId: string): void
}

function portrait(id: string) {
  return enhanceIcon(el('img', { src: '/illustrations/forms/' + id + '.png', alt: '' }))
}

function formLabel(form: SelectableForm) {
  const style = formStyles[form.id]
  return style ? form.name + '・' + style : form.name
}

/** 選取形態只更新預覽，確認時才送 use-item。 */
export function createFormWindow(root: HTMLElement, game: Game): FormWindow {
  let panel: HTMLElement | null = null

  function close() {
    panel?.remove()
    panel = null
  }

  function open(scrollId: string) {
    const { character } = game.snapshot()
    const use = game.enhancementRules.items[scrollId]?.use
    if (!character || use?.kind !== 'transform') return
    const minutes = use.durationMs / 60_000
    const choices = selectableForms(game.forms, game.formRules, use.tier, character.level)
    const pageOf = (form: SelectableForm) => form.legendary ? '傳奇' : '階 ' + form.tier
    const pages = [...new Set(choices.map(pageOf))]
    const tabs = el('div', { class: 'shape-tabs', role: 'group', 'aria-label': '變身階' })
    const grid = el('div', { class: 'shape-grid' })
    const detail = el('div', { class: 'shape-detail', 'aria-live': 'polite' })
    const message = el('div', { class: 'message', role: 'status' })
    const actions = el('div', { class: 'shape-actions' })

    function select(form: SelectableForm) {
      message.textContent = ''
      for (const card of Array.from(grid.children)) {
        card.setAttribute('aria-pressed', String(card.getAttribute('data-form-id') === form.id))
      }
      const { inventory } = game.snapshot()
      const type = inventory.equipment[weaponSlotId]?.[0]?.weaponType
      const weapon = type ? game.weaponTypes[type] : null
      const incompatible = weapon && !form.weaponClasses.includes(weapon.damageClass)
      const text = describeForm(form)
      const equipment = incompatible ? weapon.name + '不適用，視為徒手'
        : weapon?.ammo ? '箭矢 × ' + (inventory.ammo?.quantity ?? 0) : ''
      detail.replaceChildren(
        portrait(form.id),
        el('div', {},
          el('strong', {}, formLabel(form)),
          el('span', { 'data-testid': 'form-tier' }, text.tier + '　' + game.formRules.tierMinLevels[form.tier! - 1] + ' 級'),
          el('div', {}, text.weapons, el('span', { class: incompatible ? 'shape-warning' : '' }, equipment)),
          el('div', { 'data-testid': 'form-modifiers' }, ...text.modifiers.split('、').map(value => el('em', {}, value))),
        ),
      )
      const confirm = button('變身為' + form.name, '變身為' + form.name, () => {
        const result = game.dispatch({ type: 'use-item', itemId: scrollId, formId: form.id })
        if (result.ok) close()
        else message.textContent = rejectMessages[result.reason]
      })
      actions.replaceChildren(
        el('div', { title: text.rule }, '消耗 1 張卷軸，持續 ' + minutes + ' 分鐘',
          el('div', {}, '封鎖職業技能，解除不退還卷軸')),
        confirm,
      )
    }

    function showPage(page: string, selected?: SelectableForm) {
      for (const tab of Array.from(tabs.children)) tab.setAttribute('aria-pressed', String(tab.textContent === page))
      const group = choices.filter(form => pageOf(form) === page)
      grid.classList.toggle('shape-legends', page === '傳奇')
      grid.replaceChildren(...group.map(form => {
        const card = button('', '選擇' + formLabel(form), () => select(form))
        card.dataset.testid = 'form-option'
        card.dataset.formId = form.id
        const role = form.family ?? (form.weaponClasses.includes('ranged') ? '機動' : '強攻')
        const weapon = form.weaponClasses.length > 1 ? '通用' : form.weaponClasses.includes('ranged') ? '遠程' : '近戰'
        card.append(portrait(form.id), el('b', {}, formLabel(form)), el('small', {}, role + ' · ' + weapon))
        if (form.legendary) card.append(el('strong', {}, '攻速 +' + form.modifiers.attackSpeed + '%'))
        return card
      }))
      select(selected ?? group[0])
    }

    for (const page of pages) tabs.append(button(page, page, () => showPage(page)))
    const initial = choices.find(form => form.tier === choices.at(-1)?.tier)
    if (initial) showPage(pageOf(initial), initial)
    else message.textContent = '沒有可選的形態'
    close()
    panel = el(
      'section',
      { class: `window form-window ${slotClass('left')}`, role: 'dialog', 'aria-label': '選擇形態' },
      el('header', {}, el('h2', {}, '選擇形態'), el('span', {}, game.enhancementRules.items[scrollId].name), button('×', '關閉', close)),
      tabs, grid, detail, message, actions,
    )
    claimSlot(root, 'left', close)
    root.append(panel)
  }

  return { open }
}
