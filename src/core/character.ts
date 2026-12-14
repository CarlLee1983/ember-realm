import { attributeKeys, characterRules, statCoefficients, type AttributeKey, type Attributes } from '../data/character'

export { attributeKeys, characterRules, type AttributeKey, type Attributes }

/** 衍生數值鍵；順序即畫面顯示順序。 */
export const derivedStatKeys = ['attack', 'defense', 'hit', 'dodge', 'hpMax', 'mpMax'] as const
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

/** 建角預覽與核心共用同一組公式，畫面不重寫。 */
export function deriveStats(attributes: Attributes, level: number): DerivedStats {
  return mapKeys(derivedStatKeys, key => statFormulas[key](attributes, level))
}

export type CreationRejection = 'invalid-name' | 'invalid-points' | 'points-sum-mismatch' | 'attribute-over-cap'

/** 控制字元與格式字元（零寬空白、RTL 反轉等）都看不見，名稱不得含有。 */
const invisibleCharacter = /[\p{Cc}\p{Cf}]/u

function normalizeName(name: string): string {
  return name.trim()
}

function isValidName(name: string): boolean {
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
  return { name: normalizeName(name), level: startingLevel, exp: 0, unspentPoints: 0, hp: derived.hpMax, mp: derived.mpMax, attributes }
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

export function characterSnapshot(state: CharacterState): CharacterSnapshot {
  return Object.freeze({
    ...state,
    attributes: Object.freeze({ ...state.attributes }),
    derived: Object.freeze(deriveStats(state.attributes, state.level)),
  })
}
