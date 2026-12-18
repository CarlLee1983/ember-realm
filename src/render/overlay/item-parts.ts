import { enhanceIcon } from '../icon-detail'
import type { InventorySnapshot } from '../../core/inventory'
import { enhancedName, type ItemInfo } from '../../core/items'
import { artUrl, itemIcon, skillIcon } from '../art'
import { el } from './dom'

export const artIcon = (path: string) => enhanceIcon(el('img', { class: 'icon', src: artUrl(path), alt: '', width: '32', height: '32' }))

/** 依稀有度上色的道具名稱，前面帶道具圖示；數量大於 1 時附上「×數量」。 */
export const itemName = (item: ItemInfo, quantity = 1) =>
  el('span', { class: `item-name rarity-${item.rarity}` }, artIcon(itemIcon(item.id)), quantity > 1 ? `${enhancedName(item)} ×${quantity}` : enhancedName(item))

/** 技能名稱，前面帶技能圖示。 */
export const skillName = (id: string, name: string) => el('span', { class: 'item-name' }, artIcon(skillIcon(id)), name)

/** 綁定、任務與限時道具的標示：這些道具不能賣、不能存、不能丟；限時的另帶剩餘分鐘（進位）。 */
export const itemTags = (item: ItemInfo, remainingMs: number | null) => [
  ...(item.quest ? [el('span', { class: 'tag quest', 'data-testid': 'item-quest' }, '任務道具（不能賣、不能存、不能丟）')] : item.bound ? [el('span', { class: 'tag', 'data-testid': 'item-bound' }, '綁定（不能賣、不能存、不能丟）')] : []),
  ...(remainingMs === null ? [] : [el('span', { class: 'tag', 'data-testid': 'item-remaining' }, `剩餘 ${Math.ceil(remainingMs / 60_000)} 分鐘`)]),
]

/** 背包的內容指紋：限時道具的剩餘毫秒每個步長都在變，視窗只顯示到分鐘，所以指紋只算到分鐘（進位），別讓視窗每幀重建、按鈕在點擊中途消失。 */
export const packKey = (pack: InventorySnapshot['pack']) => pack.map(entry => ({ ...entry, remainingMs: entry.remainingMs === null ? null : Math.ceil(entry.remainingMs / 60_000) }))
