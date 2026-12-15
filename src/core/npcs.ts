import { freezeDeep } from './events'
import { itemInfo, type ItemInfo, type Items } from './items'
import { withinReach } from './movement'
import type { GameMap, NpcDef, NpcRole, Point } from './map'
import { stockPrice } from './shop'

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
  /** 商人的價目（依角色目前的最高等級計價）；其他 NPC 為空。 */
  readonly stock: readonly { readonly item: ItemInfo; readonly price: number }[]
}

/** 玩家位置旁邊、指定身分的 NPC；沒有就是 null。 */
export function npcInReach<R extends NpcRole>(map: GameMap, position: Point, role: R): Extract<NpcDef, { role: R }> | null {
  return map.npcs.find((npc): npc is Extract<NpcDef, { role: R }> => npc.role === role && withinReach(map, position, npc.at)) ?? null
}

/** 商人的價目引用的道具都要在資料表裡；不在就是資料錯誤。 */
export function checkNpcStock(map: GameMap, items: Items): void {
  for (const npc of map.npcs) {
    if (npc.role !== 'merchant') continue
    for (const { itemId } of npc.stock) if (!itemInfo(items, itemId)) throw new Error(`商人 ${npc.id} 賣的道具不存在：${itemId}`)
  }
}

export function npcSnapshot(map: GameMap, items: Items, npc: NpcDef, position: Point, highestLevel: number): NpcSnapshot {
  const stock = npc.role === 'merchant' ? npc.stock.flatMap(entry => {
    const item = itemInfo(items, entry.itemId)
    return item ? [{ item, price: stockPrice(entry, highestLevel) }] : []
  }) : []
  return freezeDeep({
    id: npc.id,
    role: npc.role,
    name: npc.name,
    x: npc.at.x,
    y: npc.at.y,
    inReach: withinReach(map, position, npc.at),
    line: npc.role === 'guard' ? npc.line : null,
    stock,
  })
}
