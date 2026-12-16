import type { Game } from '../../core/game'
import type { ClassSkillSnapshot } from '../../core/learning'
import { button, el } from './dom'
import { hotbarAssign } from './hotbar-assign'
import { skillName } from './item-parts'
import { learnStatusLabels, skillSourceLabels } from './labels'
import { claimSlot, slotClass } from './window-slots'

export interface SkillWindow {
  toggle(): void
}

/**
 * 技能視窗：主動技能分已學與未學兩區。已學的列出消耗、冷卻、說明，每個可以設到快捷欄任一格；
 * 未學的灰顯，列出最低學習等級、目前能不能學與技能書的來源。被動技能另列一區：學會就常駐生效、不佔快捷欄，
 * 沒學會的同樣灰顯並列出最低等級與來源。技能要求的武器類型寫成標籤；手上武器不符或目前的形態封鎖它時，那一列灰顯並寫明原因
 * （武器與形態的判斷是核心算進快照的 weaponMismatch、formBlocked，畫面不重算）。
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

  /** 技能要求的武器類型名稱（沒有限制為空陣列）。 */
  const weaponNames = ({ requiresWeapon }: ClassSkillSnapshot) => requiresWeapon.map(type => game.weaponTypes[type]?.name ?? type)

  /** 這一列不能用的原因（武器不符、形態封鎖），沒有為空陣列。 */
  const reasonsOf = (skill: ClassSkillSnapshot) => [
    ...(skill.weaponMismatch ? [`手上的武器不符：要持${weaponNames(skill).join('、')}才能施放`] : []),
    ...(skill.formBlocked ? ['形態封鎖中：解除形態後才能使用'] : []),
  ]

  function learnedRow(skill: ClassSkillSnapshot): HTMLElement {
    const { id, name, description, mpCost, cooldownMs } = skill
    const weapons = weaponNames(skill)
    const reasons = reasonsOf(skill)
    return el(
      'li',
      { 'data-testid': 'skill-item', class: reasons.length > 0 ? 'locked' : '' },
      skillName(id, name),
      el('span', { class: 'kind' }, `MP ${mpCost}`),
      el('span', { class: 'weight' }, `冷卻 ${cooldownMs / 1000} 秒`),
      ...(weapons.length > 0 ? [el('span', { class: 'tag', 'data-testid': 'skill-weapon' }, `限武器：${weapons.join('、')}`)] : []),
      ...hotbarAssign(game, { kind: 'skill', skillId: id }, name, report),
      ...(reasons.length > 0 ? [el('div', { class: 'compare-lines reason', 'data-testid': 'skill-reason' }, reasons.join('；'))] : []),
      el('div', { class: 'compare-lines' }, description),
    )
  }

  function lockedRow(skill: ClassSkillSnapshot): HTMLElement {
    const { id, name, description, mpCost, cooldownMs, minLevel, status, sources, passive } = skill
    const weapons = weaponNames(skill)
    const where = sources.length > 0 ? sources.map(source => skillSourceLabels[source]).join('、') : '尚無取得管道'
    return el(
      'li',
      { 'data-testid': passive ? 'locked-passive-item' : 'locked-skill-item', class: 'locked' },
      skillName(id, name),
      ...(passive ? [el('span', { class: 'kind' }, '被動')] : [el('span', { class: 'kind' }, `MP ${mpCost}`), el('span', { class: 'weight' }, `冷卻 ${cooldownMs / 1000} 秒`)]),
      ...(weapons.length > 0 ? [el('span', { class: 'tag', 'data-testid': 'skill-weapon' }, `限武器：${weapons.join('、')}`)] : []),
      el('div', { class: 'compare-lines' }, el('span', {}, `最低 ${minLevel} 級`), el('span', {}, learnStatusLabels[status]), el('span', {}, `技能書：${where}`)),
      el('div', { class: 'compare-lines' }, description),
    )
  }

  /** 學會的被動技能：沒有消耗與冷卻、不能放快捷欄，只列說明。 */
  function passiveRow({ id, name, description }: ClassSkillSnapshot): HTMLElement {
    return el('li', { 'data-testid': 'passive-item' }, skillName(id, name), el('span', { class: 'kind' }, '被動，學會即生效'), el('div', { class: 'compare-lines' }, description))
  }

  function build(): HTMLElement {
    const { classSkills } = game.snapshot()
    const active = classSkills.filter(skill => !skill.passive)
    const learned = active.filter(skill => skill.status === 'already-learned')
    const locked = active.filter(skill => skill.status !== 'already-learned')
    const passives = classSkills.filter(skill => skill.passive)
    return el(
      'section',
      { class: `window skill-window ${slotClass('left')}`, role: 'dialog', 'aria-label': '技能' },
      el('header', {}, el('h2', {}, '技能'), button('×', '關閉', close)),
      el('p', { class: 'message', role: 'status' }, message),
      el('h3', {}, '已學技能'),
      el('ul', { class: 'items' }, ...(learned.length > 0 ? learned.map(learnedRow) : [el('li', { class: 'empty' }, '（空）')])),
      el('h3', {}, '未學技能'),
      el('ul', { class: 'items' }, ...(locked.length > 0 ? locked.map(lockedRow) : [el('li', { class: 'empty' }, '（空）')])),
      el('h3', {}, '被動技能'),
      el('ul', { class: 'items' }, ...(passives.length > 0 ? passives.map(skill => (skill.status === 'already-learned' ? passiveRow(skill) : lockedRow(skill))) : [el('li', { class: 'empty' }, '（空）')])),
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
      claimSlot(root, 'left', close)
      panel = build()
      shown = keyOf()
      root.append(panel)
      frame = requestAnimationFrame(sync)
    },
  }
}
