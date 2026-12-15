import { button, el } from './dom'

export interface ConfirmOptions {
  /** 對話框的名稱，也是確認鈕的名稱，例如「確認強化」。 */
  readonly label: string
  readonly text: string
  readonly onConfirm: () => void
}

/**
 * 不可逆操作前的確認彈出層，沿用建角畫面的遮罩樣式：按取消只關掉，按確認才執行 onConfirm。
 * 同時只開一個，已經開著時重複呼叫不會疊上第二層。
 */
export function confirmDialog(root: HTMLElement, { label, text, onConfirm }: ConfirmOptions): void {
  if (root.querySelector('.confirm-scrim')) return
  const close = () => scrim.remove()
  const section = el(
    'section',
    { class: 'window confirm-window', role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
    el('header', {}, el('h2', {}, label)),
    el('p', { class: 'confirm-text' }, text),
    el(
      'div',
      { class: 'actions' },
      button('取消', '取消', close),
      button('確認', label, () => {
        close()
        onConfirm()
      }),
    ),
  )
  const scrim = el('div', { class: 'scrim confirm-scrim' }, section)
  root.append(scrim)
}
