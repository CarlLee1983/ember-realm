import type { InventorySnapshot } from '../core/inventory'
import { ammoRules } from '../data/combat'
import { weaponSlotId } from '../data/equipment'
import type { WeaponTypes } from '../data/weapons'

/** 快捷欄旁的箭數小字：文字與是否要用警示色。 */
export interface AmmoDisplay {
  readonly text: string
  readonly warn: boolean
}

/**
 * 手上的武器吃彈藥時才有：顯示彈藥欄裡對得上的那疊的支數；沒有、或彈藥類別不對就是 0。
 * 少於 ammoRules.lowThreshold（與核心的「彈藥不足」事件同一個門檻）或沒箭時警示。換成不吃彈藥的武器就不顯示（箭仍留在彈藥欄）。
 */
export function ammoDisplay(inventory: InventorySnapshot, weaponTypes: WeaponTypes): AmmoDisplay | null {
  const weaponType = inventory.equipment[weaponSlotId]?.[0]?.weaponType
  const category = weaponType === undefined ? undefined : weaponTypes[weaponType]?.ammo
  if (category === undefined) return null
  const stack = inventory.ammo
  const count = stack && stack.item.ammo?.category === category ? stack.quantity : 0
  return { text: `箭 ${count}`, warn: count < ammoRules.lowThreshold }
}
