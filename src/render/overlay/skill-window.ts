import type { Game } from '../../core/game'
import type { ClassSkillSnapshot } from '../../core/learning'
import { button, el } from './dom'
import { hotbarAssign } from './hotbar-assign'
import { skillName } from './item-parts'
import { learnStatusLabels, skillSourceLabels } from './labels'

export interface SkillWindow {
  toggle(): void
}

/**
 * 技能視窗：主動技能分已學與未學兩區。已學的列出消耗、冷卻、說明，每個可以設到快捷欄任一格；
 * 未學的灰顯，列出最低學習等級、目前能不能學與技能書的來源。被動技能的區塊先空著，等有被動技能再填。
 */
export function createSkillWindow(root: HTMLElement, game: Game): SkillWindow {
  let panel: HTMLElement | null = null
  let shown = ''
  let message = ''
  let frame = 0

  function close() {
    cancelAnimationFrame(frame)
    panel?.remove()
    panel = null
  }

  function report(text: string) {
    message = text
  }

  function learnedRow({ id, name, description, mpCost, cooldownMs }: ClassSkillSnapshot): HTMLElement {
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

  function lockedRow({ id, name, description, mpCost, cooldownMs, minLevel, status, sources }: ClassSkillSnapshot): HTMLElement {
    const where = sources.length > 0 ? sources.map(source => skillSourceLabels[source]).join('、') : '尚無取得管道'
    return el(
      'li',
      { 'data-testid': 'locked-skill-item', class: 'locked' },
      skillName(id, name),
      el('span', { class: 'kind' }, `MP ${mpCost}`),
      el('span', { class: 'weight' }, `冷卻 ${cooldownMs / 1000} 秒`),
      el('div', { class: 'compare-lines' }, el('span', {}, `最低 ${minLevel} 級`), el('span', {}, learnStatusLabels[status]), el('span', {}, `技能書：${where}`)),
      el('div', { class: 'compare-lines' }, description),
    )
  }

  function build(): HTMLElement {
    const { classSkills } = game.snapshot()
    const learned = classSkills.filter(skill => skill.status === 'already-learned')
    const locked = classSkills.filter(skill => skill.status !== 'already-learned')
    return el(
      'section',
      { class: 'window skill-window', role: 'dialog', 'aria-label': '技能' },
      el('header', {}, el('h2', {}, '技能'), button('×', '關閉', close)),
      el('p', { class: 'message', role: 'status' }, message),
      el('h3', {}, '已學技能'),
      el('ul', { class: 'items' }, ...(learned.length > 0 ? learned.map(learnedRow) : [el('li', { class: 'empty' }, '（空）')])),
      el('h3', {}, '未學技能'),
      el('ul', { class: 'items' }, ...(locked.length > 0 ? locked.map(lockedRow) : [el('li', { class: 'empty' }, '（空）')])),
      el('h3', {}, '被動技能'),
      el('ul', { class: 'items' }, el('li', { class: 'empty' }, '（尚無）')),
    )
  }

  const keyOf = () => JSON.stringify([game.snapshot().classSkills, message])

  /** 學會新技能、升級後等級夠了等，快照變了才重建，避免每幀重畫讓按鈕在點擊中途消失。 */
  function sync() {
    const key = keyOf()
    if (panel && key !== shown) {
      const next = build()
      panel.replaceWith(next)
      panel = next
      shown = key
    }
    frame = requestAnimationFrame(sync)
  }

  return {
    toggle() {
      if (panel) return close()
      message = ''
      panel = build()
      shown = keyOf()
      root.append(panel)
      frame = requestAnimationFrame(sync)
    },
  }
}
