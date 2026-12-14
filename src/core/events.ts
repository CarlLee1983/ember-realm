import type { EquipmentSlot, Rarity } from '../data/items'
import type { LoadBand } from './encumbrance'
import type { Loot } from './loot'

/** 事件裡指稱戰鬥雙方的方式。 */
export type Actor = { readonly kind: 'player' } | { readonly kind: 'monster'; readonly id: number }

/** 自上次讀取後發生的事；miss 時 damage 為 0。 */
export type GameEvent =
  | { readonly type: 'attack'; readonly attacker: Actor; readonly target: Actor; readonly hit: boolean; readonly damage: number }
  | { readonly type: 'killed'; readonly monsterId: number }
  | { readonly type: 'exp-gained'; readonly amount: number }
  | { readonly type: 'level-up'; readonly newLevel: number }
  | { readonly type: 'level-cap-reached' }
  | { readonly type: 'player-died' }
  /** 怪物死亡後掉在地上的東西；x、y 是掉落的格子。 */
  | { readonly type: 'loot-dropped'; readonly groundItemId: number; readonly loot: Loot; readonly x: number; readonly y: number }
  | { readonly type: 'picked-up'; readonly groundItemId: number; readonly loot: Loot }
  /** 撿起後會超過負重上限；東西留在地上。 */
  | { readonly type: 'pickup-refused'; readonly groundItemId: number; readonly loot: Loot; readonly reason: 'overweight' }
  /** 負重狀態換了一檔（normal／heavy／full）；load 是換過去的新狀態。 */
  | { readonly type: 'encumbrance-changed'; readonly load: LoadBand }
  /** 地上的東西停留時間到了，消失。 */
  | { readonly type: 'item-expired'; readonly groundItemId: number; readonly loot: Loot }
  /** 玩家自己丟到腳下的東西，groundItemId 是它在地上的編號。 */
  | { readonly type: 'dropped'; readonly groundItemId: number; readonly loot: Loot }
  | { readonly type: 'equipped'; readonly slot: EquipmentSlot; readonly itemId: string; readonly name: string; readonly rarity: Rarity }
  | { readonly type: 'unequipped'; readonly slot: EquipmentSlot; readonly itemId: string; readonly name: string; readonly rarity: Rarity }
  /** 該存檔了（目前是升級；之後回城、交易也會發）；外層收到就寫入存檔。 */
  | { readonly type: 'save-due' }

/** 事件發出時就整個凍結，外部拿到後改不到核心。 */
export function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) freezeDeep(child)
    Object.freeze(value)
  }
  return value
}
