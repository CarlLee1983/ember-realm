import type { Game } from '../../core/game'
import type { SkillSnapshot } from '../../core/skills'
import { button, el } from './dom'
import { hotbarAssign } from './hotbar-assign'
import { skillName } from './item-parts'

export interface SkillWindow {
  toggle(): void
}

/** 技能視窗：列出劍士的主動技能（消耗、冷卻、說明），每個可以設到快捷欄任一格。 */
export function createSkillWindow(root: HTMLElement, game: Game): SkillWindow {
  let panel: HTMLElement | null = null
  let message = ''

  function close() {
    panel?.remove()
    panel = null
  }

  function report(text: string) {
    message = text
    if (panel) show()
  }

  function row({ id, name, description, mpCost, cooldownMs }: SkillSnapshot): HTMLElement {
    return el(
      'li',
      { 'data-testid': 'skill-item' },
      skillName(id, name),
      el('span', { class: 'kind' }, `MP ${mpCost}`),
      el('span', { class: 'weight' }, `冷卻 ${cooldownMs / 1000} 秒`),
      ...hotbarAssign(game, { kind: 'skill', skillId: id }, name, report),
      el('div', { class: 'compare-lines' }, description),
    )
  }

  function show() {
    const next = el(
      'section',
      { class: 'window skill-window', role: 'dialog', 'aria-label': '技能' },
      el('header', {}, el('h2', {}, '技能'), button('×', '關閉', close)),
      el('p', { class: 'message', role: 'status' }, message),
      el('ul', { class: 'items' }, ...game.snapshot().skills.map(row)),
    )
    if (panel) panel.replaceWith(next)
    else root.append(next)
    panel = next
  }

  return {
    toggle() {
      if (panel) close()
      else {
        message = ''
        show()
      }
    },
  }
}
