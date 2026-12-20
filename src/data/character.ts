/** 屬性鍵：力量、敏捷、體質、智力、精神；順序即畫面顯示順序。 */
export const attributeKeys = ['str', 'dex', 'con', 'int', 'spi'] as const
export type AttributeKey = (typeof attributeKeys)[number]
export type Attributes = Readonly<Record<AttributeKey, number>>

/** 衍生數值鍵；順序即畫面顯示順序。 */
export const derivedStatKeys = [
  'meleeDamage',
  'meleeHit',
  'rangedDamage',
  'rangedHit',
  'dodge',
  'defense',
  'hpMax',
  'hpRegen',
  'magicDamage',
  'mpMax',
  'mpRegen',
  'magicResist',
  'attackSpeed',
  'moveSpeed',
  'damageReduction',
  'companionPowerPct',
  'healBonus',
  'carryCapacity',
] as const
export type DerivedStatKey = (typeof derivedStatKeys)[number]

export const characterRules = {
  startingLevel: 1,
  nameMaxLength: 12,
  /** 徒手時的普攻間隔；持武器時改用武器的間隔。 */
  attackIntervalMs: 1000,
} as const

/** 全職業共用的配點規則（見 GLOSSARY「屬性」「餘燼精華」）。 */
export const growthRules = {
  /** 最高等級到達這一級起，每升一個沒到過的等級得點數。 */
  pointsFromLevel: 30,
  /** 每次給的點數。 */
  pointsPerGrant: 1,
  /** 任何屬性（含重置與餘燼精華）都不能超過的上限。 */
  attributeHardCap: 35,
  /** 每個角色最多使用的餘燼精華顆數。 */
  essenceLimit: 5,
  /** 每顆餘燼精華給的屬性點。 */
  pointsPerEssence: 1,
} as const

/**
 * 經驗曲線的參數；曲線由 src/core/experience.ts 產生。第 n 級升 n + 1 級的需求，轉折等級以前是前一級乘 early，
 * 之後乘較小的 late；等級上限 nominalCap（需求表有 nominalCap − 1 段）。數字與怪物經驗一起由平衡模擬驗證。
 */
export const experienceCurveRules = {
  start: 1500,
  early: 1.25,
  turnLevel: 40,
  late: 1.05,
  // 從指定等級升下一級起，將原本四捨五入後的需求乘一次。
  highLevel: { fromLevel: 50, multiplier: 4 },
  nominalCap: 99,
} as const

/** 階梯斷點表：[屬性值, 累計加成]，屬性值遞增；查表取不超過目前屬性值的最後一項，未達第一項為 0。最後一項的屬性值是屬性硬上限。 */
export type Breakpoints = readonly (readonly [number, number])[]

/** 每項屬性對各衍生數值的階梯加成；表只列有加成的組合。 */
export const attributeBreakpoints: Readonly<Record<AttributeKey, Readonly<Partial<Record<DerivedStatKey, Breakpoints>>>>> = {
  str: {
    meleeDamage: [[14, 1], [16, 2], [18, 3], [20, 4], [22, 5], [24, 6], [26, 7], [28, 8], [30, 9], [32, 10], [34, 11], [35, 11]],
    meleeHit: [[14, 1], [16, 2], [18, 3], [20, 4], [22, 5], [24, 6], [26, 7], [28, 8], [30, 9], [32, 10], [34, 11], [35, 11]],
    carryCapacity: [[10, 10], [12, 20], [14, 30], [16, 40], [18, 50], [20, 60], [22, 70], [24, 80], [26, 90], [28, 100], [30, 110], [32, 120], [34, 130], [35, 130]],
  },
  dex: {
    rangedDamage: [[13, 1], [15, 2], [17, 3], [19, 4], [21, 5], [23, 6], [25, 7], [27, 8], [29, 9], [31, 10], [33, 11], [35, 11]],
    rangedHit: [[13, 1], [15, 2], [17, 3], [19, 4], [21, 5], [23, 6], [25, 7], [27, 8], [29, 9], [31, 10], [33, 11], [35, 11]],
    dodge: [[12, 1], [14, 2], [16, 3], [18, 4], [20, 5], [22, 6], [24, 7], [26, 8], [28, 9], [30, 10], [32, 11], [34, 12], [35, 12]],
  },
  con: {
    defense: [[12, 1], [15, 2], [18, 3], [21, 4], [24, 5], [27, 6], [30, 7], [33, 8], [35, 8]],
    hpRegen: [[12, 1], [18, 2], [24, 3], [30, 4], [35, 4]],
  },
  int: {
    magicDamage: [[12, 1], [14, 2], [16, 3], [18, 4], [20, 5], [22, 6], [24, 7], [26, 8], [28, 9], [30, 10], [32, 11], [34, 12], [35, 12]],
  },
  spi: {
    mpRegen: [[12, 1], [18, 2], [24, 3], [30, 4], [35, 4]],
    magicResist: [[12, 1], [15, 2], [18, 3], [21, 4], [24, 5], [27, 6], [30, 7], [33, 8], [35, 8]],
  },
}

/** 負重比例超過 heavyAbove 停止自然回復、超過 overloadedAbove 不能攻擊與施法、達到 100% 不能撿取與買入（見 GLOSSARY「負重」）。 */
export const encumbranceRules = {
  heavyAbove: 0.45,
  overloadedAbove: 0.8,
} as const
