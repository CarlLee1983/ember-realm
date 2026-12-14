import { attributeKeys, characterRules, experienceCurve, statCoefficients, type AttributeKey, type Attributes } from '../data/character'
import { regenRules } from '../data/combat'

export { attributeKeys, characterRules, type AttributeKey, type Attributes }

/** 衍生數值鍵；順序即畫面顯示順序。 */
export const derivedStatKeys = ['attack', 'defense', 'hit', 'dodge', 'hpMax', 'mpMax', 'carryCapacity'] as const
export type DerivedStatKey = (typeof derivedStatKeys)[number]
export type DerivedStats = Readonly<Record<DerivedStatKey, number>>

type Formula = (attributes: Attributes, level: number) => number

const k = statCoefficients

const statFormulas: Readonly<Record<DerivedStatKey, Formula>> = {
  attack: (a, level) => a.str * k.attackPerStr + level * k.attackPerLevel,
  defense: a => Math.floor(a.con / k.defenseConDivisor),
  hit: (a, level) => a.dex * k.hitPerDex + level * k.hitPerLevel,
  dodge: a => a.dex * k.dodgePerDex,
  hpMax: (a, level) => k.hpBase + a.con * k.hpPerCon + (level - 1) * k.hpPerLevel,
  mpMax: (a, level) => k.mpBase + a.int * k.mpPerInt + (level - 1) * k.mpPerLevel,
  carryCapacity: a => k.carryBase + a.str * k.carryPerStr,
}

function sumOf(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/** 以鍵陣列建出每個鍵都有值的物件；Object.fromEntries 丟失鍵型別，轉型只在這一處。 */
function mapKeys<Key extends string>(keys: readonly Key[], valueOf: (key: Key) => number): Readonly<Record<Key, number>> {
  return Object.fromEntries(keys.map(key => [key, valueOf(key)])) as Record<Key, number>
}

export function mapAttributes(valueOf: (key: AttributeKey) => number): Attributes {
  return mapKeys(attributeKeys, valueOf)
}

/** 建角預覽與核心共用同一組公式，畫面不重寫。bonuses 是裝備等額外加成，直接加在公式結果上。 */
export function deriveStats(attributes: Attributes, level: number, bonuses: Partial<DerivedStats> = {}): DerivedStats {
  return mapKeys(derivedStatKeys, key => statFormulas[key](attributes, level) + (bonuses[key] ?? 0))
}

export type CreationRejection = 'invalid-name' | 'invalid-points' | 'points-sum-mismatch' | 'attribute-over-cap'

/** 控制字元與格式字元（零寬空白、RTL 反轉等）都看不見，名稱不得含有。 */
const invisibleCharacter = /[\p{Cc}\p{Cf}]/u

function normalizeName(name: string): string {
  return name.trim()
}

export function isValidName(name: string): boolean {
  const normalized = normalizeName(name)
  const length = [...normalized].length
  return length >= 1 && length <= characterRules.nameMaxLength && !invisibleCharacter.test(normalized)
}

/** 建角指令的檢查，核心與建角畫面共用；通過回傳 null。 */
export function checkCreation(name: string, points: Attributes): CreationRejection | null {
  if (!isValidName(name)) return 'invalid-name'
  const spent = attributeKeys.map(key => points[key])
  if (spent.some(value => !Number.isInteger(value) || value < 0)) return 'invalid-points'
  if (sumOf(spent) !== characterRules.initialPoints) return 'points-sum-mismatch'
  const { baseAttribute, attributeCap } = characterRules
  if (spent.some(value => baseAttribute + value > attributeCap)) return 'attribute-over-cap'
  return null
}

export type AllocationRejection = 'invalid-points' | 'insufficient-points'

/** 分配屬性點指令的檢查：每個指定的值都要是正整數，總和不得超過可用點數；通過回傳 null。 */
export function checkAllocation(points: Partial<Attributes>, unspentPoints: number): AllocationRejection | null {
  const spent = attributeKeys.flatMap(key => (points[key] === undefined ? [] : [points[key]]))
  if (spent.length === 0 || spent.some(value => !Number.isInteger(value) || value <= 0)) return 'invalid-points'
  return sumOf(spent) > unspentPoints ? 'insufficient-points' : null
}

export interface CharacterState {
  readonly name: string
  readonly level: number
  /** 曾經到過的最高等級；降級後再升回去不會重複得到屬性點。 */
  readonly highestLevel: number
  readonly exp: number
  readonly unspentPoints: number
  readonly hp: number
  readonly mp: number
  readonly attributes: Attributes
}

export interface CharacterSnapshot extends CharacterState {
  readonly derived: DerivedStats
}

export function newCharacter(name: string, points: Attributes): CharacterState {
  const { startingLevel, baseAttribute } = characterRules
  const attributes = mapAttributes(key => baseAttribute + points[key])
  const derived = deriveStats(attributes, startingLevel)
  return { name: normalizeName(name), level: startingLevel, highestLevel: startingLevel, exp: 0, unspentPoints: 0, hp: derived.hpMax, mp: derived.mpMax, attributes }
}

/** 確認即生效；本核心沒有重置屬性點的路徑。 */
export function allocatePoints(state: CharacterState, points: Partial<Attributes>): CharacterState {
  const spent = mapAttributes(key => points[key] ?? 0)
  return {
    ...state,
    unspentPoints: state.unspentPoints - sumOf(Object.values(spent)),
    attributes: mapAttributes(key => state.attributes[key] + spent[key]),
  }
}

/** 等級上限；由經驗曲線的長度決定。 */
export const levelCap = experienceCurve.length + 1

/** 從該等級升到下一級所需的經驗；已在上限時為 null。畫面可用它畫經驗條。 */
export function expToNextLevel(level: number): number | null {
  return experienceCurve[level - 1] ?? null
}

export interface ExperienceGain {
  readonly state: CharacterState
  /** 這次連升到的每一級，依序排列。 */
  readonly levelsReached: readonly number[]
  /** 實際入帳的經驗；跨過等級上限時只算到上限為止，已在上限則為 0。 */
  readonly credited: number
  /** 這次得到的屬性點；只有超過 highestLevel 的等級才給。 */
  readonly pointsGained: number
}

/** 升到 level 得到的屬性點：只有超過 highestLevel 的等級才給。 */
export function pointsForReaching(level: number, highestLevel: number): number {
  return level > highestLevel ? characterRules.pointsPerLevel : 0
}

/** 加經驗並處理連升多級；升到沒到過的等級才給屬性點，升級都會 HP/MP 補滿。到達上限後經驗歸零且不再累積。 */
export function grantExperience(state: CharacterState, amount: number): ExperienceGain {
  let { level, exp } = state
  const levelsReached: number[] = []
  exp += amount
  for (let needed = expToNextLevel(level); needed !== null && exp >= needed; needed = expToNextLevel(level)) {
    exp -= needed
    level += 1
    levelsReached.push(level)
  }
  let credited = amount
  if (level >= levelCap) {
    credited -= exp
    exp = 0
  }
  if (levelsReached.length === 0) return { state: { ...state, exp }, levelsReached, credited, pointsGained: 0 }
  const derived = deriveStats(state.attributes, level)
  const pointsGained = sumOf(levelsReached.map(reached => pointsForReaching(reached, state.highestLevel)))
  const unspentPoints = state.unspentPoints + pointsGained
  return { state: { ...state, level, highestLevel: Math.max(state.highestLevel, level), exp, unspentPoints, hp: derived.hpMax, mp: derived.mpMax }, levelsReached, credited, pointsGained }
}

/** 自然回復一次：體質回 HP、智力回 MP，不超過上限；multiplier 放大每次回復的量（安全區）。 */
export function regenerate(state: CharacterState, multiplier = 1): CharacterState {
  const derived = deriveStats(state.attributes, state.level)
  const hp = Math.min(derived.hpMax, state.hp + Math.floor(state.attributes.con * regenRules.hpPerCon * multiplier))
  const mp = Math.min(derived.mpMax, state.mp + Math.floor(state.attributes.int * regenRules.mpPerInt * multiplier))
  return hp === state.hp && mp === state.mp ? state : { ...state, hp, mp }
}

export function characterSnapshot(state: CharacterState, bonuses: Partial<DerivedStats> = {}): CharacterSnapshot {
  return Object.freeze({
    ...state,
    attributes: Object.freeze({ ...state.attributes }),
    derived: Object.freeze(deriveStats(state.attributes, state.level, bonuses)),
  })
}
