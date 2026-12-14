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
  /** 每升一級得到的屬性點。 */
  pointsPerLevel: 1,
  /** 角色普攻的固定間隔。 */
  attackIntervalMs: 1000,
} as const

/**
 * 經驗曲線：第 n 項是從 n 級升到 n + 1 級所需的經驗；長度決定等級上限（項數 + 1）。
 * 前段升得快、後段明顯變慢；實際平衡在 ticket 13 調整。
 */
export const experienceCurve = [20, 45, 80, 130, 200, 290, 400, 540, 720, 940, 1200, 1500, 1850, 2250] as const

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
  carryBase: 20,
  carryPerStr: 5,
} as const

/** 負重比例超過 heavyAbove 時停止自然回復；達到 100% 時不能再撿取（見 GLOSSARY「負重」）。 */
export const encumbranceRules = {
  heavyAbove: 0.5,
} as const
