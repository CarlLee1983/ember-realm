import { itemRef } from './items'
import { emit, type Session } from './session'
import { STEP_MS } from './timing'

/** 背包裡的限時道具隨遊戲時間扣剩餘毫秒（一個步長扣一個步長）；歸零的刪除，發「道具到期」與存檔事件。 */
export function expireTimedItems(s: Session) {
  if (!s.inventory.pack.some(entry => entry.remainingMs !== undefined)) return
  const aged = s.inventory.pack.map(entry => (entry.remainingMs === undefined ? entry : { ...entry, remainingMs: entry.remainingMs - STEP_MS }))
  s.inventory = { ...s.inventory, pack: aged.filter(entry => entry.remainingMs === undefined || entry.remainingMs > 0) }
  for (const entry of aged) {
    const info = entry.remainingMs !== undefined && entry.remainingMs <= 0 ? s.items[entry.itemId] : undefined
    if (!info) continue
    emit(s, { type: 'timed-item-expired', ...itemRef({ id: entry.itemId, name: info.name, rarity: info.rarity, enhancement: 0 }) })
    emit(s, { type: 'save-due' })
  }
}
