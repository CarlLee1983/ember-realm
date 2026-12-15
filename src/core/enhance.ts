import { ammoSlotId } from '../data/equipment'
import { clampVitals } from './character'
import { blazeGain, instanceInfo, previewEnhance, type EnhanceRejection } from './enhancement'
import type { EnhancePlace } from './events'
import { countInPack, removeItem, wornIn, type InventoryState } from './inventory'
import { itemInfo, itemRef, type ItemInstance } from './items'
import { emit, playerStats, type Session } from './session'
import type { CommandResult } from './commands/types'

/** 強化指令指定的目標：背包裡的某個實例（強化階缺省 0），或身上某個欄位格（index 缺省 0）。 */
export type EnhanceTarget =
  | { readonly kind: 'pack'; readonly itemId: string; readonly enhancement?: number }
  | { readonly kind: 'slot'; readonly slot: string; readonly index?: number }

/** 目標指到的實例與它的位置；彈藥欄不是一件裝備，指到時以彈藥的道具 id 回報（之後會因不可強化被拒）。 */
function locate(s: Session, target: EnhanceTarget): { readonly instance: ItemInstance; readonly place: EnhancePlace } | null {
  if (target.kind === 'pack') {
    const instance = { itemId: target.itemId, enhancement: target.enhancement ?? 0 }
    return countInPack(s.inventory.pack, instance.itemId, instance.enhancement) > 0 ? { instance, place: { kind: 'pack' } } : null
  }
  const index = target.index ?? 0
  const instance = target.slot === ammoSlotId ? s.inventory.ammo && { itemId: s.inventory.ammo.itemId, enhancement: 0 } : wornIn(s.inventory, target.slot, index)
  return instance ? { instance, place: { kind: 'slot', slot: target.slot, index } } : null
}

/** 把這件實例換成新的強化階（level 為 null 就是毀損、移除）；背包裡原位換階，身上留在原格。 */
function replace(inventory: InventoryState, { itemId, enhancement }: ItemInstance, place: EnhancePlace, level: number | null): InventoryState {
  if (place.kind === 'slot') {
    const cells = (inventory.equipment[place.slot] ?? []).map((cell, at) => (at === place.index ? level === null ? null : { itemId, enhancement: level } : cell))
    return { ...inventory, equipment: { ...inventory.equipment, [place.slot]: cells } }
  }
  if (level === null) return removeItem(inventory, itemId, 1, enhancement) ?? inventory
  const at = inventory.pack.findIndex(entry => entry.itemId === itemId && entry.enhancement === enhancement)
  return { ...inventory, pack: inventory.pack.map((entry, index) => (index === at ? { ...entry, enhancement: level } : entry)) }
}

/**
 * 強化：判定順序是沒有卷軸、目標不存在、不可強化、類別不符、已到上限，被拒不消耗卷軸、不取亂數、不發任何事件。
 * 成立後固定消耗一張卷軸，先取一個「成功與否」亂數（安全線內也取，結果必成功）；熾燃卷軸成功後再取一個「加幾階」亂數（夾在上限）。
 * 失敗就是毀損：實例從背包或身上移除，身上的重算衍生數值並把 HP／MP 夾到新上限。每次嘗試後發 enhanced 與 save-due；
 * 負重、戰鬥、隱身與休閒模式都不影響，強化也不算出手（不解除隱身）。
 */
export function enhanceItem(s: Session, command: { readonly scrollId: string; readonly target: EnhanceTarget }): CommandResult {
  const { character } = s
  if (!character) return { ok: false, reason: 'no-character' }
  const scroll = itemInfo(s.items, command.scrollId)
  if (scroll?.enhanceClass === undefined || countInPack(s.inventory.pack, command.scrollId) === 0) return refuse('no-scroll')
  const located = locate(s, command.target)
  const info = located && instanceInfo(s.gear, located.instance)
  if (!located || !info) return refuse('no-target')
  const preview = previewEnhance(s.gear, located.instance, command.scrollId)
  if (!preview.ok) return refuse(preview.reason)
  const spent = removeItem(s.inventory, command.scrollId, 1)
  if (!spent) return refuse('no-scroll')
  const roll = s.random()
  const succeeded = preview.safe || roll < preview.successRate
  const after = succeeded ? preview.level + (scroll.blaze === true ? Math.min(blazeGain(s.gear.enhancement, s.random()), s.gear.enhancement.maxLevel - preview.level) : 1) : null
  s.inventory = replace(spent, located.instance, located.place, after)
  s.character = clampVitals(character, playerStats(s, character))
  emit(s, { type: 'enhanced', item: itemRef(info), after, scroll: itemRef(scroll), blaze: scroll.blaze === true, result: succeeded ? 'success' : 'destroyed', place: located.place })
  emit(s, { type: 'save-due' })
  return { ok: true }
}

function refuse(reason: EnhanceRejection): CommandResult {
  return { ok: false, reason }
}
