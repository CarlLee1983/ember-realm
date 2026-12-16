export type SlotName = 'left' | 'right'

/** 視窗掛在哪個槽位的 CSS 類別；位置寫在 overlay.css（左槽讓出同伴列，右槽貼右緣）。 */
export const slotClass = (slot: SlotName) => `slot-${slot}`

const holders = new WeakMap<HTMLElement, Map<SlotName, () => void>>()

/**
 * 主視窗收成左右兩槽、各一個：視窗打開時呼叫它登記自己的 close，同槽原本開著的視窗就被關掉（取代）。
 * close 必須可以重複呼叫（視窗自己走遠關閉後，登記的 close 仍留在這裡）。
 */
export function claimSlot(root: HTMLElement, slot: SlotName, close: () => void): void {
  const held = holders.get(root) ?? new Map<SlotName, () => void>()
  holders.set(root, held)
  const previous = held.get(slot)
  held.set(slot, close)
  if (previous && previous !== close) previous()
}
