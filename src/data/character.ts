/** 屬性鍵：力量、敏捷、體質、智力；順序即畫面顯示順序。 */
export const attributeKeys = ['str', 'dex', 'con', 'int'] as const
export type AttributeKey = (typeof attributeKeys)[number]
export type Attributes = Readonly<Record<AttributeKey, number>>

export const characterRules = {
  startingLevel: 1,
  baseAttribute: 8,
  /** 建角時可分配的點數。 */
  initialPoints: 12,
  /** 建角分配後，單項屬性的上限。 */
  attributeCap: 18,
  nameMaxLength: 12,
} as const

/** 衍生數值公式的係數；平衡調整（ticket 13）只改這裡，公式形狀在 core。 */
export const statCoefficients = {
  attackPerStr: 1,
  attackPerLevel: 1,
  defenseConDivisor: 2,
  hitPerDex: 2,
  hitPerLevel: 1,
  dodgePerDex: 1,
  hpBase: 50,
  hpPerCon: 5,
  hpPerLevel: 10,
  mpBase: 10,
  mpPerInt: 3,
  mpPerLevel: 3,
} as const
