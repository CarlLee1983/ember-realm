import { hotbarPageSize, hotbarSize } from '../core/hotbar'

/** 快捷欄的頁數：由格數與每頁格數推出，不另寫一份。 */
export const hotbarPageCount = hotbarSize / hotbarPageSize

let page = 0

/**
 * 快捷欄目前顯示哪一頁（從 0 起算）：純畫面狀態，不存檔、不進核心，載入存檔永遠回第 1 頁。
 * 數字鍵 1 到 8 對應目前頁的第 1 到 8 格，Tab 往後換頁、Shift+Tab 往前（頭尾相接）。
 */
export const hotbarPages = {
  current: () => page,
  /** 換頁：delta 為 1 往後、-1 往前。 */
  step(delta: 1 | -1) {
    page = (page + delta + hotbarPageCount) % hotbarPageCount
  },
  /** 目前頁第 index 格（從 0 起算）在整個快捷欄裡的格號。 */
  slotOf: (index: number) => page * hotbarPageSize + index,
}

/** 快捷欄格號（從 0 起算）的文字：第一頁寫「第 N 格」，之後的頁寫「第 P 頁第 N 格」。 */
export function describeSlot(slot: number): string {
  const number = (slot % hotbarPageSize) + 1
  const pageNumber = Math.floor(slot / hotbarPageSize) + 1
  return pageNumber === 1 ? `第 ${number} 格` : `第 ${pageNumber} 頁第 ${number} 格`
}
