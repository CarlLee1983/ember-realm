import { button, el } from './dom'

export interface ConfirmOptions {
  /** 對話框的名稱，也是確認鈕的名稱，例如「確認強化」。 */
  readonly label: string
  readonly text: string
  readonly onConfirm: () => void
  /** 內文與按鈕之間的輸入欄。confirm 交給它決定何時停用；stops 排進 Tab 的循環。 */
  readonly field?: (confirm: HTMLButtonElement) => { node: Node; stops: readonly (HTMLInputElement | HTMLButtonElement)[] }
}

/**
 * 不可逆操作前的統一確認元件，沿用建角畫面的遮罩樣式：按取消或 Esc 只關掉，按確認才執行 onConfirm。
 * 同時只開一個，已經開著時重複呼叫不會疊上第二層。
 */
export function confirmDialog(root: HTMLElement, { label, text, onConfirm, field }: ConfirmOptions): void {
  if (root.querySelector('.confirm-scrim')) return
  const opener = document.activeElement
  const close = () => {
    window.removeEventListener('keydown', handleKeys, {capture:true})
    scrim.remove()
    // Let the HUD release inert first. A new dialog or a caller's own focus takes priority.
    queueMicrotask(() => {
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({preventScroll:true})
      }
    })
  }
  const handleKeys = (event: KeyboardEvent) => {
    if (!scrim.isConnected) {
      window.removeEventListener('keydown', handleKeys, {capture:true})
      return
    }
    if (event.key === 'Escape') {
      event.stopImmediatePropagation()
      close()
    } else if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      event.stopImmediatePropagation()
      const live = stops.filter(stop => !stop.disabled)
      const at = live.findIndex(stop => stop === document.activeElement)
      const step = event.shiftKey ? -1 : 1
      const next = at < 0 ? live.at(event.shiftKey ? -1 : 0) : live[(at + step + live.length) % live.length]
      next?.focus({preventScroll:true})
    }
  }
  const cancel = button('取消', '取消', close)
  const confirm = button('確認', label, () => {
    close()
    onConfirm()
  })
  const extra = field?.(confirm)
  const stops = [...(extra?.stops ?? []), cancel, confirm]
  const section = el(
    'section',
    { class: 'window confirm-window', role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
    el('header', {}, el('h2', {}, label)),
    el('p', { class: 'confirm-text' }, text),
    ...(extra ? [extra.node] : []),
    el('div', { class: 'actions' }, cancel, confirm),
  )
  const scrim = el('div', { class: 'scrim confirm-scrim' }, section)
  window.addEventListener('keydown', handleKeys, {capture:true})
  root.append(scrim)
  cancel.focus({preventScroll:true})
}
