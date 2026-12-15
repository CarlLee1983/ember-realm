import { enhancedName, type ItemInfo } from '../../core/items'
import { artUrl, itemIcon, skillIcon } from '../art'
import { el } from './dom'

/** 32×32 的像素圖示；用瀏覽器的最近鄰縮放，不糊。 */
export const artIcon = (path: string) => el('img', { class: 'icon', src: artUrl(path), alt: '', width: '32', height: '32' })

/** 依稀有度上色的道具名稱，前面帶道具圖示；數量大於 1 時附上「×數量」。 */
export const itemName = (item: ItemInfo, quantity = 1) =>
  el('span', { class: `item-name rarity-${item.rarity}` }, artIcon(itemIcon(item.id)), quantity > 1 ? `${enhancedName(item)} ×${quantity}` : enhancedName(item))

/** 技能名稱，前面帶技能圖示。 */
export const skillName = (id: string, name: string) => el('span', { class: 'item-name' }, artIcon(skillIcon(id)), name)
