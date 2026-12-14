import type { EquipmentSlot, Rarity } from '../data/items'
import type { LoadBand } from './encumbrance'
import type { Loot } from './loot'
import type { NpcRole, Tile } from './map'

/** 事件裡指稱戰鬥雙方的方式。 */
export type Actor = { readonly kind: 'player' } | { readonly kind: 'monster'; readonly id: number }

export type TransactionAction = 'buy' | 'sell' | 'deposit' | 'withdraw'

/** 自上次讀取後發生的事；miss 時 damage 為 0。 */
export type GameEvent =
  | { readonly type: 'attack'; readonly attacker: Actor; readonly target: Actor; readonly hit: boolean; readonly damage: number }
  | { readonly type: 'killed'; readonly monsterId: number }
  | { readonly type: 'exp-gained'; readonly amount: number }
  /** pointsGained：這次升級實際得到的屬性點；降級後重新升回到過的等級為 0。 */
  | { readonly type: 'level-up'; readonly newLevel: number; readonly pointsGained: number }
  | { readonly type: 'level-cap-reached' }
  /**
   * 玩家死亡與損失內容；mapId、tile 是死亡的地點，之後玩家已在城鎮重生。
   * droppedItem 是掉落的那件裝備的道具 id，沒掉為 null（此時 droppedName、droppedRarity 也是 null）；它躺在 mapId 的 tile 上。
   */
  | {
      readonly type: 'player-died'
      readonly expLost: number
      readonly levelBefore: number
      readonly levelAfter: number
      readonly droppedItem: string | null
      readonly droppedName: string | null
      readonly droppedRarity: Rarity | null
      readonly mapId: string
      readonly tile: Tile
    }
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
  /** 走到 NPC 旁邊了；畫面依 role 打開商店、倉庫或對話框。 */
  | { readonly type: 'npc-interacted'; readonly npcId: string; readonly role: NpcRole }
  /** 買賣與倉庫存取成交；gold 是花掉或賺到的金幣（存取為 0）。 */
  | {
      readonly type: 'transaction'
      readonly action: TransactionAction
      readonly itemId: string
      readonly name: string
      readonly rarity: Rarity
      readonly quantity: number
      readonly gold: number
    }
  /** 使用了技能（扣了 MP、進入冷卻）；效果另有 attack 或 buff-started 事件。 */
  | { readonly type: 'skill-used'; readonly skillId: string; readonly name: string }
  | { readonly type: 'buff-started'; readonly skillId: string; readonly name: string; readonly durationMs: number }
  | { readonly type: 'buff-ended'; readonly skillId: string; readonly name: string }
  /** 用掉一個消耗品；hp、mp 是實際回復的量（補到上限為止），沒有回復效果的為 0。 */
  | { readonly type: 'item-used'; readonly itemId: string; readonly name: string; readonly rarity: Rarity; readonly hp: number; readonly mp: number }
  /** 玩家被傳回城鎮（回城卷軸）。 */
  | { readonly type: 'returned-to-town' }
  /** 玩家走上場景切換點或被傳回城鎮，換到另一張地圖；name 是新地圖的名稱。 */
  | { readonly type: 'map-changed'; readonly mapId: string; readonly name: string }
  /** 被擊殺的怪物重生了；monsterId 與它被擊殺前相同。 */
  | { readonly type: 'monster-respawned'; readonly monsterId: number }
  /** 該存檔了（升級、交易、回城、死亡、切換休閒模式、調整倍率、切換靜音）；外層收到就寫入存檔。 */
  | { readonly type: 'save-due' }

/** 事件發出時就整個凍結，外部拿到後改不到核心。 */
export function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) freezeDeep(child)
    Object.freeze(value)
  }
  return value
}
