import { button, el } from './dom'

export interface LiveWindowView {
  /** 目前畫面內容的指紋；回傳 null 代表視窗該關了（NPC 不在旁邊了）。指紋變了才重建。 */
  key(): string | null
  /** 視窗內容；close 給「關閉」按鈕用。 */
  build(close: () => void): HTMLElement
}

export interface LiveWindow {
  open(): void
  close(): void
  isOpen(): boolean
}

/** 跟著核心快照即時更新的視窗：內容變了才重建（避免按鈕在點擊中途消失），條件不成立就自己關掉。 */
export function createLiveWindow(root: HTMLElement, view: LiveWindowView): LiveWindow {
  let panel: HTMLElement | null = null
  let shown = ''
  let frame = 0

  function close() {
    cancelAnimationFrame(frame)
    panel?.remove()
    panel = null
  }

  function sync() {
    const key = view.key()
    if (key === null) return close()
    if (panel && key !== shown) {
      const next = view.build(close)
      panel.replaceWith(next)
      panel = next
      shown = key
    }
    frame = requestAnimationFrame(sync)
  }

  function open() {
    close()
    const key = view.key()
    if (key === null) return
    panel = view.build(close)
    shown = key
    root.append(panel)
    frame = requestAnimationFrame(sync)
  }

  return { open, close, isOpen: () => panel !== null }
}

/** 視窗標題列：標題與關閉鈕。 */
export const windowHeader = (title: string, close: () => void) => el('header', {}, el('h2', {}, title), button('×', '關閉', close))
