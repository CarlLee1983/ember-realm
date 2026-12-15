/** 結構上有特殊規則的欄位 id：握法與彈藥規則依它們套用，其餘欄位只靠資料描述。 */
export const weaponSlotId = 'weapon'
export const offhandSlotId = 'offhand'
export const ammoSlotId = 'ammo'

/** 防具材質（見 GLOSSARY「防具材質」）：輕、中、重三級；職業以清單限定能穿哪些。 */
export const armorMaterials = ['light', 'medium', 'heavy'] as const
export type ArmorMaterial = (typeof armorMaterials)[number]

/** 彈藥類別；武器類型以類別指定吃哪一種彈藥。 */
export const ammoCategories = ['arrow'] as const
export type AmmoCategory = (typeof ammoCategories)[number]

export interface SlotDef {
  readonly id: string
  readonly name: string
  /** 同一欄位能同時穿幾件（戒指 2）；彈藥欄是整疊，容量固定 1。 */
  readonly capacity: number
  /** 穿在這裡的防具要帶材質；項鍊與戒指不分材質。 */
  readonly material: boolean
}

export type EquipmentSlots = readonly SlotDef[]

/** 裝備欄位：十格（戒指兩格）加上專放箭矢的彈藥欄；順序即畫面列出的順序。 */
export const equipmentSlots: EquipmentSlots = [
  { id: weaponSlotId, name: '武器', capacity: 1, material: false },
  { id: offhandSlotId, name: '副手', capacity: 1, material: true },
  { id: 'head', name: '頭部', capacity: 1, material: true },
  { id: 'body', name: '身體', capacity: 1, material: true },
  { id: 'hands', name: '手部', capacity: 1, material: true },
  { id: 'feet', name: '腳部', capacity: 1, material: true },
  { id: 'cloak', name: '披風', capacity: 1, material: true },
  { id: 'necklace', name: '項鍊', capacity: 1, material: false },
  { id: 'ring', name: '戒指', capacity: 2, material: false },
  { id: ammoSlotId, name: '彈藥', capacity: 1, material: false },
]
