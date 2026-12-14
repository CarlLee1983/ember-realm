import type { CharacterSnapshot } from '../../core/character'
import type { Game } from '../../core/game'
import { createAllocator } from './allocator'
import { button, el } from './dom'
import { rejectMessages } from './labels'

export interface CharacterWindow {
  toggle(): void
}

/** 角色資訊視窗：每次開啟重讀核心快照；有可用點數時可預覽並確認。 */
export function createCharacterWindow(root: HTMLElement, game: Game): CharacterWindow {
  let panel: HTMLElement | null = null

  function close() {
    panel?.remove()
    panel = null
  }

  function open() {
    const { character } = game.snapshot()
    if (!character) return
    close()
    panel = build(character)
    root.append(panel)
  }

  function build(character: CharacterSnapshot): HTMLElement {
    const { name, level, exp, hp, mp, derived, attributes, unspentPoints } = character
    const editable = unspentPoints > 0
    const message = el('p', { class: 'message', role: 'status' })
    const confirm = el('button', { type: 'button', disabled: '' }, '確認分配')

    const allocator = createAllocator({
      base: attributes,
      level,
      budget: unspentPoints,
      maxPerAttribute: Number.POSITIVE_INFINITY,
      editable,
      remainingLabel: '可用點數',
      onChange: () => {
        confirm.disabled = allocator.remaining() === unspentPoints
      },
    })

    confirm.addEventListener('click', () => {
      const chosen = allocator.points()
      const result = game.dispatch({
        type: 'allocate-points',
        points: Object.fromEntries(Object.entries(chosen).filter(([, value]) => value > 0)),
      })
      if (result.ok) open()
      else message.textContent = rejectMessages[result.reason]
    })

    const rows: readonly { label: string; value: string; id: string }[] = [
      { label: '名稱', value: name, id: 'info-name' },
      { label: '等級', value: String(level), id: 'info-level' },
      { label: '經驗', value: String(exp), id: 'info-exp' },
      { label: 'HP', value: `${hp} / ${derived.hpMax}`, id: 'info-hp' },
      { label: 'MP', value: `${mp} / ${derived.mpMax}`, id: 'info-mp' },
    ]
    const info = el(
      'dl',
      { class: 'info' },
      ...rows.flatMap(({ label, value, id }) => [el('dt', {}, label), el('dd', { 'data-testid': id }, value)]),
    )

    return el(
      'section',
      { class: 'window character-window', role: 'dialog', 'aria-label': '角色資訊' },
      el('header', {}, el('h2', {}, '角色資訊'), button('×', '關閉', close)),
      info,
      allocator.element,
      ...(editable ? [message, el('div', { class: 'actions' }, confirm)] : []),
    )
  }

  return { toggle: () => (panel ? close() : open()) }
}
