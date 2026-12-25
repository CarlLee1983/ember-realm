import { freezeDeep } from './events'
import type { HireOffer } from './hiring'
import { itemInfo, type ItemInfo, type Items } from './items'
import { withinReach } from './movement'
import type { GameMap, NpcDef, NpcRole, Point } from './map'
import { atoneOffer, priceFactors, reputationTier } from './reputation'
import { stockPrice } from './shop'
import type { ReputationRules } from '../data/reputation'
import type { MapId, World } from './world'

export interface NpcSnapshot {
  readonly id: string
  readonly role: NpcRole
  readonly name: string
  readonly x: number
  readonly y: number
  /** 玩家站在它旁邊，可以買賣、存取。 */
  readonly inReach: boolean
  /** 守衛的指引；其他 NPC 為 null。 */
  readonly line: string | null
  /** 商人的價目（依角色目前的最高等級與聲望級計價）；其他 NPC 為空。 */
  readonly stock: readonly { readonly item: ItemInfo; readonly price: number }[]
  /** 商人的賣出價倍率（畫面把它交給 `sellPrice` 算背包道具的賣價）；其他 NPC 為 1。 */
  readonly sellFactor: number
  /** 祭司的贖罪：現價、步長與是否能贖（聲望已在平凡上緣或以上不能）；其他 NPC 為 null。 */
  readonly atone: AtoneOffer | null
  /** 招募官的雇用清單（價格含聲望調整、不能雇用的原因）；其他 NPC 為空。 */
  readonly hires: readonly HireOffer[]
  /** 船夫的航線：對岸地圖的名稱與船票價格；其他 NPC 為 null。 */
  readonly passage: Passage | null
}

export interface Passage {
  readonly name: string
  readonly fare: number
}

export interface AtoneOffer {
  readonly price: number
  readonly step: number
  readonly available: boolean
}

/** 玩家的聲望與最高等級：決定商人價格與贖罪現價。 */
export interface Standing {
  readonly highestLevel: number
  readonly reputation: number
}

/** 玩家位置旁邊、指定身分的 NPC；沒有就是 null。 */
export function npcInReach<R extends NpcRole>(map: GameMap, position: Point, role: R): Extract<NpcDef, { role: R }> | null {
  return map.npcs.find((npc): npc is Extract<NpcDef, { role: R }> => npc.role === role && withinReach(map, position, npc.at)) ?? null
}

/** 世界裡 id 為 npcId 的 NPC 與它所在的地圖；正常資料恰有一筆（任務 NPC 由 checkQuests 擋），回傳全部好讓資料檢查區分「不存在」與「重複」。 */
export function findNpcs(world: World, npcId: string): readonly { readonly mapId: MapId; readonly map: GameMap; readonly npc: NpcDef }[] {
  return Object.entries(world.maps).flatMap(([mapId, map]) => map.npcs.filter(npc => npc.id === npcId).map(npc => ({ mapId, map, npc })))
}

/** 商人的價目引用的道具都要在資料表裡；不在就是資料錯誤。 */
export function checkNpcStock(map: GameMap, items: Items): void {
  for (const npc of map.npcs) {
    if (npc.role !== 'merchant') continue
    for (const { itemId } of npc.stock) if (!itemInfo(items, itemId)) throw new Error(`商人 ${npc.id} 賣的道具不存在：${itemId}`)
  }
}

export function npcSnapshot(map: GameMap, items: Items, npc: NpcDef, position: Point, standing: Standing, rules: ReputationRules, hires: readonly HireOffer[] = [], passage: Passage | null = null): NpcSnapshot {
  const prices = priceFactors(rules, standing.reputation)
  const stock = npc.role === 'merchant' ? npc.stock.flatMap(entry => {
    const item = itemInfo(items, entry.itemId)
    return item ? [{ item, price: stockPrice(entry, standing.highestLevel, prices.buy) }] : []
  }) : []
  return freezeDeep({
    id: npc.id,
    role: npc.role,
    name: npc.name,
    x: npc.at.x,
    y: npc.at.y,
    inReach: withinReach(map, position, npc.at),
    line: npc.role === 'guard' ? (reputationTier(rules, standing.reputation) === 'infamous' ? npc.infamousLine ?? npc.line : npc.line) : null,
    stock,
    sellFactor: npc.role === 'merchant' ? prices.sell : 1,
    atone: npc.role === 'priest' ? atoneOffer(rules, standing) : null,
    hires,
    passage,
  })
}
