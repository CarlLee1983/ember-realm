import type { GameEvent } from '../core/events'
import { isNotable } from '../core/items'
import type { GoldLoot, ItemLoot, Loot } from '../core/loot'

/** 「值得特別提示」的唯一定義：稀有度到門檻的道具。訊息欄、浮動文字、音效與地上標籤都問這裡，要改只改這一處。 */
export function isNotableLoot(loot: Loot): loot is ItemLoot {
  return loot.kind === 'item' && isNotable(loot.rarity)
}

/** 史詩層級：值得提示之中最高的一層，訊息與音效比稀有更強。判定同樣只在這個檔案。 */
export function isEpicLoot(loot: Loot): loot is ItemLoot {
  return loot.kind === 'item' && loot.rarity === 'epic'
}

/** 怪物掉落的史詩道具；不是這種事件就回傳 null。 */
export function epicDrop(event: GameEvent): ItemLoot | null {
  return (event.type === 'loot-dropped' || event.type === 'loot-bagged') && isEpicLoot(event.loot) ? event.loot : null
}

/** 怪物掉落的值得提示的道具；不是這種事件就回傳 null。 */
export function notableDrop(event: GameEvent): ItemLoot | null {
  return (event.type === 'loot-dropped' || event.type === 'loot-bagged') && isNotableLoot(event.loot) ? event.loot : null
}

/** 值得提示的道具在地上停留到期消失。 */
export function notableExpiry(event: GameEvent): ItemLoot | null {
  return event.type === 'item-expired' && isNotableLoot(event.loot) ? event.loot : null
}

/** 撿起金幣。 */
export function goldPickup(event: GameEvent): GoldLoot | null {
  return (event.type === 'picked-up' || event.type === 'loot-bagged') && event.loot.kind === 'gold' ? event.loot : null
}
