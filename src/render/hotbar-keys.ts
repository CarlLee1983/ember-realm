import type { Game, RejectReason } from '../core/game'
import { hotbarPageSize } from '../core/hotbar'
import { onShortcut } from './shortcut'

/** 數字鍵 1 到 8 依序對應快捷欄第 1 到 8 格。 */
const hotbarKeyCodes = Array.from({ length: hotbarPageSize }, (_, slot) => `Digit${slot + 1}`)

/** 按數字鍵使用快捷欄；被拒（MP 不足、冷卻中、沒有目標……）時把原因交給 onRejected。 */
export function bindHotbarKeys(game: Game, onRejected: (reason: RejectReason) => void) {
  onShortcut(code => {
    const slot = hotbarKeyCodes.indexOf(code)
    if (slot < 0) return
    const result = game.dispatch({ type: 'use-hotbar', slot })
    // 建角畫面還開著時的按鍵不算數，也不必提醒。
    if (!result.ok && result.reason !== 'no-character') onRejected(result.reason)
  })
}
