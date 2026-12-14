import type { ItemInfo } from '../../core/items'
import { el } from './dom'

/** 依稀有度上色的道具名稱；數量大於 1 時附上「×數量」。 */
export const itemName = (item: ItemInfo, quantity = 1) => el('span', { class: `item-name rarity-${item.rarity}` }, quantity > 1 ? `${item.name} ×${quantity}` : item.name)
