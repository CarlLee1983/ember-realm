import type { Game, RejectReason } from '../core/game'
import { hotbarPageSize } from '../core/hotbar'
import { hotbarPages } from './hotbar-page'
import { onShortcut } from './shortcut'

/** 數字鍵 1 到 8 依序對應目前頁的第 1 到 8 格。 */
const hotbarKeyCodes = Array.from({ length: hotbarPageSize }, (_, slot) => `Digit${slot + 1}`)

/**
 * 按數字鍵使用目前頁的快捷欄格，Tab 往後換頁、Shift+Tab 往前；被拒（MP 不足、冷卻中、沒有目標……）時把原因交給 onRejected。
 * 建角畫面還開著（沒有角色）時 Tab 不攔，才不影響表單的鍵盤操作。
 */
export function bindHotbarKeys(game: Game, onRejected: (reason: RejectReason) => void) {
  onShortcut((code, event) => {
    // 經典版由 forge-hud 統一解析，避免換頁時也觸發舊的數字別名。
    if (document.documentElement.dataset.ui === 'b') return
    if (code === 'Tab' && game.snapshot().character) {
      event.preventDefault()
      hotbarPages.step(event.shiftKey ? -1 : 1)
      return
    }
    const index = hotbarKeyCodes.indexOf(code)
    if (index < 0) return
    const result = game.dispatch({ type: 'use-hotbar', slot: hotbarPages.slotOf(index) })
    // 建角畫面還開著時的按鍵不算數，也不必提醒。
    if (!result.ok && result.reason !== 'no-character') onRejected(result.reason)
  })
}
