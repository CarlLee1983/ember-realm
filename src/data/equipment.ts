/** 結構上有特殊規則的欄位 id：握法與彈藥規則依它們套用，其餘欄位只靠資料描述。 */
export const weaponSlotId = 'weapon'
export const offhandSlotId = 'offhand'
export const ammoSlotId = 'ammo'

/** 防具材質（見 GLOSSARY「防具材質」）：輕、中、重三級；職業以清單限定能穿哪些。 */
export const armorMaterials = ['light', 'medium', 'heavy'] as const
export type ArmorMaterial = (typeof armorMaterials)[number]

/** 強化類別：欄位屬於哪一類，決定能用哪一種強化卷軸與每階的加成；項鍊、戒指與彈藥欄不可強化（欄位的 enhanceClass 為 null）。 */
export const enhanceClasses = ['weapon', 'armor'] as const
export type EnhanceClass = (typeof enhanceClasses)[number]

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
  /** 穿在這裡的裝備屬於哪個強化類別；不可強化的欄位為 null。 */
  readonly enhanceClass: EnhanceClass | null
  /** 必要欄位：目標裝備的完成判定與內容測試看它（武器、身體、頭部、手部、腳部）。 */
  readonly required: boolean
}

export type EquipmentSlots = readonly SlotDef[]

/** 裝備欄位：十格（戒指兩格）加上專放箭矢的彈藥欄；順序即畫面列出的順序。 */
export const equipmentSlots: EquipmentSlots = [
  { id: weaponSlotId, name: '武器', capacity: 1, material: false, enhanceClass: 'weapon', required: true },
  { id: offhandSlotId, name: '副手', capacity: 1, material: true, enhanceClass: 'armor', required: false },
  { id: 'head', name: '頭部', capacity: 1, material: true, enhanceClass: 'armor', required: true },
  { id: 'body', name: '身體', capacity: 1, material: true, enhanceClass: 'armor', required: true },
  { id: 'hands', name: '手部', capacity: 1, material: true, enhanceClass: 'armor', required: true },
  { id: 'feet', name: '腳部', capacity: 1, material: true, enhanceClass: 'armor', required: true },
  { id: 'cloak', name: '披風', capacity: 1, material: true, enhanceClass: 'armor', required: false },
  { id: 'necklace', name: '項鍊', capacity: 1, material: false, enhanceClass: null, required: false },
  { id: 'ring', name: '戒指', capacity: 2, material: false, enhanceClass: null, required: false },
  { id: ammoSlotId, name: '彈藥', capacity: 1, material: false, enhanceClass: null, required: false },
]
