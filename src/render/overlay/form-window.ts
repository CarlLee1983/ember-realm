import type { Game } from '../../core/game'
import { selectableForms } from '../../core/forms'
import { monsterIcon } from '../art'
import { describeForm } from '../form-text'
import { button, el } from './dom'
import { artIcon } from './item-parts'
import { rejectMessages } from './labels'
import { claimSlot, slotClass } from './window-slots'

export interface FormWindow {
  /** 用變身卷軸 scrollId 開形態選單（核心對沒帶形態 id 的 use-item 回 needs-form 時）。 */
  open(scrollId: string): void
}

/**
 * 形態選單（左槽）：列出核心純函式 selectableForms 給的可選形態（階不高於卷軸、角色等級達標），每列帶外觀、階數、修正、可用武器與技能集規則；
 * 按「變身為……」才送 use-item（帶 formId），卷軸到那時才消耗；被拒的原因顯示在視窗訊息行，成功就關窗。階與等級的判斷全在核心，畫面不重算。
 */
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
    const message = el('p', { class: 'message', role: 'status' })
    const rows = selectableForms(game.forms, game.formRules, use.tier, character.level).map(form => {
      const text = describeForm(form)
      return el(
        'li',
        { 'data-testid': 'form-option', 'data-form-id': form.id },
        el('span', { class: 'item-name' }, artIcon(monsterIcon(form.art)), form.name),
        el('span', { class: 'kind', 'data-testid': 'form-tier' }, text.tier),
        el('div', { class: 'compare-lines modifiers', 'data-testid': 'form-modifiers' }, text.modifiers),
        el('div', { class: 'compare-lines' }, text.weapons, '　', text.rule),
        button('變身', `變身為${form.name}`, () => {
          const result = game.dispatch({ type: 'use-item', itemId: scrollId, formId: form.id })
          if (result.ok) close()
          else message.textContent = rejectMessages[result.reason]
        }),
      )
    })
    close()
    panel = el(
      'section',
      { class: `window form-window ${slotClass('left')}`, role: 'dialog', 'aria-label': '選擇形態' },
      el('header', {}, el('h2', {}, '選擇形態'), button('×', '關閉', close)),
      el('p', { class: 'hint' }, '變身後職業技能會被封鎖，時間到或手動解除才會恢復；手動解除不退還卷軸。'),
      message,
      el('ul', { class: 'items' }, ...(rows.length > 0 ? rows : [el('li', { class: 'empty' }, '（沒有可選的形態）')])),
    )
    claimSlot(root, 'left', close)
    root.append(panel)
  }

  return { open }
}
