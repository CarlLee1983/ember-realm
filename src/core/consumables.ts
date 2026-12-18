import { satietyRules } from '../data/satiety'
import { growthRules } from '../data/character'
import type { ItemUse } from '../data/items'
import type { DerivedStats, CharacterState } from './character'
import { countInPack, removeItem, type InventoryState } from './inventory'
import { itemInfo, type ItemInfo, type Items } from './items'

export type { ItemUse }

export type ConsumeRejection = 'item-not-found' | 'not-usable'

/** level-too-low：低於道具的最低使用等級；essence-cap-reached：餘燼精華用滿了；needs-allocation：重置道具要先在配點畫面分配，由 reset-attributes 指令生效；needs-target：強化卷軸要先選目標，由 enhance 指令生效。 */
export type UseRejection = 'item-wrong-class' | 'satiety-full' | 'level-too-low' | 'essence-cap-reached' | 'needs-allocation' | 'needs-target'

export type Consumption =
  | { readonly ok: true; readonly inventory: InventoryState; readonly item: ItemInfo; readonly use: ItemUse }
  | { readonly ok: false; readonly reason: ConsumeRejection }

/** 從背包用掉一個消耗品；沒有這件、或它沒有效果就被拒。效果由呼叫端套用。 */
export function consumeItem(inventory: InventoryState, items: Items, itemId: string): Consumption {
  const item = itemInfo(items, itemId)
  const removed = item && countInPack(inventory.pack, itemId) > 0 ? removeItem(inventory, itemId, 1) : null
  if (!item || !removed) return { ok: false, reason: 'item-not-found' }
  const use = items[itemId]?.use
  return use ? { ok: true, inventory: removed, item, use } : { ok: false, reason: 'not-usable' }
}

/** 用掉前的條件：依序檢查本職、等級、精華上限；重置道具與強化卷軸不能直接用。通過回傳 null，道具才真正消耗。 */
export function checkUse(item: ItemInfo, use: ItemUse, state: CharacterState): UseRejection | null {
  if (item.classRestriction && !item.classRestriction.includes(state.classId)) return 'item-wrong-class'
  if (item.minLevel !== undefined && state.level < item.minLevel) return 'level-too-low'
  if (use.kind === 'eat' && state.satiety >= satietyRules.max) return 'satiety-full'
  if (use.kind === 'grant-points' && state.essenceUsed >= growthRules.essenceLimit) return 'essence-cap-reached'
  if (use.kind === 'reset-attributes') return 'needs-allocation'
  if (use.kind === 'enhance') return 'needs-target'
  return null
}

export interface Restoration {
  readonly state: CharacterState
  /** 實際回復的量（補到上限為止）。 */
  readonly hp: number
  readonly mp: number
}

/** 回復 HP／MP，不超過上限。 */
export function restore(state: CharacterState, use: Extract<ItemUse, { kind: 'restore' }>, stats: DerivedStats): Restoration {
  const hp = Math.min(stats.hpMax, state.hp + (use.hp ?? 0))
  const mp = Math.min(stats.mpMax, state.mp + (use.mp ?? 0))
  return { state: { ...state, hp, mp }, hp: hp - state.hp, mp: mp - state.mp }
}
