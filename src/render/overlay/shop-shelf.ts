import type { Game, Snapshot } from '../../core/game'
import { isValidQuantity, roundWeight, type InventorySnapshot } from '../../core/inventory'
import type { ItemInfo } from '../../core/items'
import { purchaseLimit } from '../../core/shop'
import { rejectMessages } from './labels'

export type Merchant = Snapshot & { npc: Snapshot['npcs'][number] }
export type Listing = Merchant['npc']['stock'][number]

export const shelves = ['全部', '補給', '卷軸', '技能書', '武器', '防具'] as const
export type Shelf = typeof shelves[number]

export function shelfOf(game: Game, item: ItemInfo): Shelf {
  if (item.kind === 'weapon' || item.kind === 'ammo') return '武器'
  if (item.kind === 'armor') return '防具'
  switch (game.enhancementRules.items[item.id]?.use?.kind) {
    case 'learn-skill': return '技能書'
    case 'enhance':
    case 'transform':
    case 'return-to-settlement':
    case 'open-teleport': return '卷軸'
    default: return '補給'
  }
}

/** 買 quantity 件的花費、買後負重與不能買的原因；數量無效時花費為 0。 */
export function purchaseQuote(inventory: Pick<InventorySnapshot, 'gold' | 'weight' | 'capacity'>, { item, price }: Listing, quantity: number) {
  const max = purchaseLimit(inventory, price, item.weight)
  const valid = isValidQuantity(quantity) && Number.isSafeInteger(quantity)
  const count = valid ? quantity : 0
  const cost = price * count
  const reason = !valid ? '請輸入正整數'
    : cost > inventory.gold ? '金幣不足，還差 ' + (cost - inventory.gold)
    : count > max ? '超出負重上限' : ''
  return { valid, max, cost, load: roundWeight(inventory.weight + item.weight * count), reason }
}

/** 照畫面上的報價成交。shown 是玩家看到的內容，latest 是按下當時的內容，對不上就不成交。 */
export function purchase(game: Game, shown: Merchant, latest: Merchant, listing: Listing, quantity: number): { ok: boolean; text: string } {
  const { item, price } = listing
  const [before, after] = [shown.inventory, latest.inventory]
  if (latest.npc.stock.find(entry => entry.item.id === item.id)?.price !== price ||
      before.gold !== after.gold || before.weight !== after.weight || before.capacity !== after.capacity) {
    return { ok: false, text: '交易內容已變動，請重新確認' }
  }
  const { reason } = purchaseQuote(after, listing, quantity)
  if (reason) return { ok: false, text: reason }
  const result = game.dispatch({ type: 'buy', itemId: item.id, quantity })
  return result.ok ? { ok: true, text: '已購買 ' + item.name + ' ×' + quantity } : { ok: false, text: rejectMessages[result.reason] }
}
