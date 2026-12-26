import { artIcon } from './item-parts'
import { button, el } from './dom'
import './item-card.css'

export interface ItemCardContent {
  icon: string
  title: Node
  lines: readonly Node[]
  actions: readonly Node[]
}

/** 點格子時跳在視窗旁的資訊卡，背包、裝備、商店、倉庫與技能共用。卡片永遠在視窗外側，不遮住同一視窗的其他格子。 */
export function createItemCard(root: HTMLElement, panel: HTMLElement, side: 'left' | 'right', onDismiss: () => void, subject = '道具') {
  const body = el('div', { class: 'ic-body' })
  const actions = el('div', { class: 'ic-actions' })
  const card = el('section', { class: 'item-card', role: 'group', 'aria-label': subject + '資訊', tabindex: '-1' },
    button('×', '收起' + subject + '資訊', dismiss), body, actions)
  // 按住 Enter 不能連續使用、丟棄或卸下。
  actions.addEventListener('keydown', event => { if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault() })
  let anchor: HTMLElement | undefined
  // 後來打開的視窗要一次 Esc 就關得掉。只是重畫的視窗會同時移除舊的，不算。
  const opened = new MutationObserver(records => {
    if (!card.isConnected) return close()
    if (records.some(({ addedNodes, removedNodes }) => !removedNodes.length &&
        Array.from(addedNodes).some(node => node instanceof HTMLElement && node !== panel && node.classList.contains('window')))) dismiss()
  })

  function dismiss() {
    close()
    onDismiss()
  }

  function close() {
    const back = card.contains(document.activeElement) ? anchor : undefined
    anchor = undefined
    card.onpointerleave = null
    card.remove()
    opened.disconnect()
    back?.focus({ preventScroll: true })
    document.removeEventListener('pointerdown', onPointer, true)
    window.removeEventListener('keydown', onKey, true)
  }

  /** 內容已經用完。游標還在卡片上時先停用並留著，免得連點的下一擊落到後面的地圖。 */
  function retire() {
    if (!card.matches(':hover')) return close()
    actions.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach(control => { control.disabled = true })
    card.onpointerleave = close
  }

  function onPointer({ target, offsetX }: PointerEvent) {
    // 視窗可能連同卡片一起被移除，這時只收掉監聽。
    if (!card.isConnected) return close()
    if (!(target instanceof Element) || target.closest('.confirm-scrim')) return
    // 地圖、怪物、掉落物與底部面板不是視窗：邊打邊看時點它們，卡片照樣留著。
    const clicked = target.closest('.window')
    if (!clicked) {
      // Phaser 擋掉 canvas 的預設行為，焦點不會自己離開：留在下拉選單或數量欄會吃掉快捷鍵，留在按鈕上 Enter 會誤觸。
      const held = document.activeElement
      if (held instanceof HTMLElement && panel.contains(held)) held.blur()
      return
    }
    // 拖曳格子區的捲軸不算點空白處。
    if (clicked === panel && offsetX >= target.clientWidth && target.matches('.fb-grid, .shop-grid, .book-list')) return
    if (clicked !== panel || target.matches('.fb-grid, .fb-grid > span, .fg-board, .shop-grid, .book-list, .book-list > h3')) dismiss()
  }

  function onKey(event: KeyboardEvent) {
    if (!card.isConnected) return close()
    if (event.key !== 'Escape' || event.defaultPrevented || root.querySelector('.confirm-scrim')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    dismiss()
  }

  function place() {
    if (!anchor) return
    const frame = panel.getBoundingClientRect()
    const cell = anchor.getBoundingClientRect()
    const floor = root.querySelector('.realm-panel')?.getBoundingClientRect().top ?? innerHeight
    card.style.maxHeight = floor - 16 + 'px'
    const { width, height } = card.getBoundingClientRect()
    const left = side === 'left' ? frame.left - width - 8 : frame.right + 8
    const top = Math.max(8, Math.min(floor - height - 8, cell.top))
    card.style.left = left - frame.left - panel.clientLeft + 'px'
    card.style.top = top - frame.top - panel.clientTop + 'px'
  }

  return {
    actions,
    isOpen: () => card.isConnected,
    contains: (node: Element | null) => card.contains(node),
    focus: () => card.focus({ preventScroll: true }),
    close,
    retire,
    show(target: HTMLElement, { icon, title, lines, actions: buttons }: ItemCardContent) {
      anchor = target
      card.onpointerleave = null
      body.replaceChildren(el('div', { class: 'ic-head' }, artIcon(icon), title), el('div', { class: 'ic-lines' }, ...lines))
      // 同一批按鈕留在原位，數值更新時不打斷按到一半的點擊與鍵盤焦點。
      if (buttons.length !== actions.children.length || buttons.some((node, index) => node !== actions.children[index])) actions.replaceChildren(...buttons)
      if (!card.isConnected) {
        panel.append(card)
        document.addEventListener('pointerdown', onPointer, true)
        window.addEventListener('keydown', onKey, true)
        opened.observe(root, { childList: true })
      }
      place()
    },
  }
}
