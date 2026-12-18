import { button, el } from './dom'
import { claimSlot, slotClass, type SlotName } from './window-slots'

export interface LiveWindowView {
  /** 目前畫面內容的指紋；回傳 null 代表視窗該關了（NPC 不在旁邊了）。指紋變了才重建。 */
  key(): string | null
  /** 視窗內容；close 給「關閉」按鈕用。 */
  build(close: () => void): HTMLElement
  /** 指紋不變時可局部更新，保留正在編輯的欄位。 */
  refresh?(): void
}

export interface LiveWindow {
  open(): void
  close(): void
  /** 在原位更新已開啟的視窗，沿用既有的逐幀排程。 */
  refreshNow(): void
  isOpen(): boolean
}

/** 跟著核心快照即時更新的視窗：內容變了才重建（避免按鈕在點擊中途消失），條件不成立就自己關掉；打開時佔用 slot 槽位，取代同槽的視窗。 */
export function createLiveWindow(root: HTMLElement, view: LiveWindowView, slot: SlotName): LiveWindow {
  let panel: HTMLElement | null = null
  let shown = ''
  let frame = 0

  function close() {
    cancelAnimationFrame(frame)
    panel?.remove()
    panel = null
  }

  function refreshNow() {
    if (!panel) return
    const key = view.key()
    if (key === null) return close()
    if (key !== shown) {
      const next = view.build(close)
      next.classList.add(slotClass(slot))
      panel.replaceWith(next)
      panel = next
      shown = key
    } else view.refresh?.()
  }

  function sync() {
    refreshNow()
    if (panel) frame = requestAnimationFrame(sync)
  }

  function open() {
    close()
    const key = view.key()
    if (key === null) return
    claimSlot(root, slot, close)
    panel = view.build(close)
    panel.classList.add(slotClass(slot))
    shown = key
    root.append(panel)
    frame = requestAnimationFrame(sync)
  }

  return { open, close, refreshNow, isOpen: () => panel !== null }
}

/** 視窗標題列：標題與關閉鈕。 */
export const windowHeader = (title: string, close: () => void) => el('header', {}, el('h2', {}, title), button('×', '關閉', close))
