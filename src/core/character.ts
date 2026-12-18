import { defaultGender, isGender, type Gender } from '../data/appearance'
import { characterRules, growthRules } from '../data/character'
import type { ClassDef, Classes } from '../data/classes'
import { freezeDeep } from './events'
import type { RecoveryLedger } from './recovery'
import { satietyRules } from '../data/satiety'
import type { ReputationHolder } from './reputation'
import type { ReputationTier } from '../data/reputation'
import { expToNextLevel, levelCap } from './experience'
import { attributeKeys, deriveStats, mapAttributes, sumOf, type AttributeKey, type Attributes, type DerivedStats } from './stats'

export { attributeKeys, characterRules, deriveStats, expToNextLevel, growthRules, levelCap, mapAttributes, type AttributeKey, type Attributes, type DerivedStats }
export { derivedStatKeys, nextThreshold, type DerivedStatKey, type Threshold } from './stats'

export type CreationPointsRejection = 'invalid-points' | 'points-sum-mismatch' | 'attribute-over-cap'
export type CreationRejection = 'invalid-name' | 'unknown-class' | 'invalid-gender' | CreationPointsRejection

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

/** 建角時某項屬性分配後的上限：職業的個別覆寫優先，否則用預設上限。 */
export function creationCap(classDef: ClassDef, key: AttributeKey): number {
  return classDef.creation.capOverrides[key] ?? classDef.creation.cap
}

/** 建角池的分配檢查（建角與重置共用）：整數、非負、總和剛好等於建角點數、各屬性不超過建角上限；通過回傳 null。 */
export function checkCreationPoints(points: Attributes, classDef: ClassDef): CreationPointsRejection | null {
  const spent = attributeKeys.map(key => points[key])
  if (spent.some(value => !Number.isInteger(value) || value < 0)) return 'invalid-points'
  if (sumOf(spent) !== classDef.creation.points) return 'points-sum-mismatch'
  if (attributeKeys.some(key => classDef.attributes[key] + points[key] > creationCap(classDef, key))) return 'attribute-over-cap'
  return null
}

/** 職業 id 對到的職業資料；只認資料表自己的鍵（不吃原型鏈上的 constructor 之類）。 */
export function findClass(classes: Classes, classId: string): ClassDef | null {
  return Object.hasOwn(classes, classId) ? (classes[classId] ?? null) : null
}

/** 建角指令的檢查，核心與建角畫面共用，依序是名稱、職業 id、性別、配點（點數與上限讀該職業的資料）；通過回傳 null。 */
export function checkCreation(name: string, classId: string, points: Attributes, classes: Classes, gender?: Gender): CreationRejection | null {
  if (!isValidName(name)) return 'invalid-name'
  const classDef = findClass(classes, classId)
  if (!classDef) return 'unknown-class'
  if (gender !== undefined && !isGender(gender)) return 'invalid-gender'
  return checkCreationPoints(points, classDef)
}

export type AllocationRejection = 'invalid-points' | 'insufficient-points' | 'over-attribute-cap'

/** 分配屬性點指令的檢查：每個指定的值都要是正整數，總和不得超過可用點數，分配後任何屬性都不得超過硬上限；通過回傳 null。 */
export function checkAllocation(points: Partial<Attributes>, unspentPoints: number, attributes: Attributes): AllocationRejection | null {
  const spent = attributeKeys.flatMap(key => (points[key] === undefined ? [] : [points[key]]))
  if (spent.length === 0 || spent.some(value => !Number.isInteger(value) || value <= 0)) return 'invalid-points'
  if (sumOf(spent) > unspentPoints) return 'insufficient-points'
  return attributeKeys.some(key => attributes[key] + (points[key] ?? 0) > growthRules.attributeHardCap) ? 'over-attribute-cap' : null
}

export interface CharacterState extends RecoveryLedger, ReputationHolder {
  readonly name: string
  readonly classId: string
  readonly gender: Gender
  readonly level: number
  /** 曾經到過的最高等級；降級後再升回去不會重複得到屬性點。 */
  readonly highestLevel: number
  readonly exp: number
  readonly unspentPoints: number
  /** 已使用的餘燼精華顆數；重置不退還。 */
  readonly essenceUsed: number
  readonly hp: number
  readonly mp: number
  readonly attributes: Attributes
  /** 飽食度：整數，0 到 satietyRules.max；低於門檻停止自然回復。 */
  readonly satiety: number
}

export interface CharacterSnapshot extends CharacterState {
  /** 聲望級（由 reputation 推導，不存檔）。 */
  readonly reputationTier: ReputationTier
  readonly className: string
  readonly derived: DerivedStats
  /** 每個角色的餘燼精華使用上限。 */
  readonly essenceLimit: number
  /** 飽食度上限與是否低於門檻（畫面不自己判斷門檻）。 */
  readonly satietyMax: number
  readonly satietyLow: boolean
  /** 重置屬性畫面需要的點數池。 */
  readonly reset: ResetPlan
}

export function newCharacter(name: string, points: Attributes, classId: string, classDef: ClassDef, gender: Gender = defaultGender(classId)): CharacterState {
  const attributes = mapAttributes(key => classDef.attributes[key] + points[key])
  const derived = deriveStats(attributes, characterRules.startingLevel, classDef)
  return {
    name: normalizeName(name),
    classId,
    gender,
    level: characterRules.startingLevel,
    highestLevel: characterRules.startingLevel,
    exp: 0,
    unspentPoints: 0,
    essenceUsed: 0,
    hp: derived.hpMax,
    mp: derived.mpMax,
    attributes,
    satiety: satietyRules.max,
    reputation: 0,
    recoveryRecords: [],
    nextRecordId: 1,
  }
}

/** 確認即生效；重置屬性走 resetAttributes。 */
export function allocatePoints(state: CharacterState, points: Partial<Attributes>): CharacterState {
  const spent = mapAttributes(key => points[key] ?? 0)
  return {
    ...state,
    unspentPoints: state.unspentPoints - sumOf(Object.values(spent)),
    attributes: mapAttributes(key => state.attributes[key] + spent[key]),
  }
}

/** 到過的最高等級累計賺到的升級點數：從給點門檻等級起，每個等級給 pointsPerGrant。 */
export function earnedLevelPoints(highestLevel: number): number {
  return growthRules.pointsPerGrant * Math.max(0, highestLevel - growthRules.pointsFromLevel + 1)
}

/** 重置屬性畫面需要的點數池：建角池（受建角上限）、升級池（依最高等級）、精華池（依已用餘燼精華）。 */
export interface ResetPlan {
  /** 重置後所有屬性回到的職業基礎值。 */
  readonly base: Attributes
  readonly creationPoints: number
  readonly creationCaps: Attributes
  readonly levelPoints: number
  readonly essencePoints: number
  /** 升級池加精華池：建角池以外的點數，可以不分完。 */
  readonly extraPoints: number
  /** 任何屬性的硬上限。 */
  readonly attributeCap: number
}

export function resetPlan(state: CharacterState, classDef: ClassDef): ResetPlan {
  const levelPoints = earnedLevelPoints(state.highestLevel)
  const essencePoints = growthRules.pointsPerEssence * state.essenceUsed
  return {
    base: classDef.attributes,
    creationPoints: classDef.creation.points,
    creationCaps: mapAttributes(key => creationCap(classDef, key)),
    levelPoints,
    essencePoints,
    extraPoints: levelPoints + essencePoints,
    attributeCap: growthRules.attributeHardCap,
  }
}

export type ResetRejection = CreationPointsRejection | 'insufficient-points' | 'over-attribute-cap'

/** 重置屬性指令的檢查，核心與重置畫面共用：建角池走建角檢查，其餘點數是非負整數、總和不超過其餘池、最終屬性不超過硬上限；通過回傳 null。 */
export function checkReset(creation: Attributes, extra: Attributes, state: CharacterState, classDef: ClassDef): ResetRejection | null {
  const rejected = checkCreationPoints(creation, classDef)
  if (rejected) return rejected
  const spent = attributeKeys.map(key => extra[key])
  if (spent.some(value => !Number.isInteger(value) || value < 0)) return 'invalid-points'
  const plan = resetPlan(state, classDef)
  if (sumOf(spent) > plan.extraPoints) return 'insufficient-points'
  return attributeKeys.some(key => classDef.attributes[key] + creation[key] + extra[key] > plan.attributeCap) ? 'over-attribute-cap' : null
}

/** 目前 HP／MP 夾到衍生數值的上限（卸下加成上限的裝備、讀檔時裝備對不上）。 */
export function clampVitals(state: CharacterState, derived: Pick<DerivedStats, 'hpMax' | 'mpMax'>): CharacterState {
  return { ...state, hp: Math.min(state.hp, derived.hpMax), mp: Math.min(state.mp, derived.mpMax) }
}

/** 重置生效：屬性 = 職業基礎值 + 建角分配 + 其餘分配，沒分完的其餘點數留成未分配點數；已用精華顆數不動，HP／MP 夾到新上限。呼叫前須通過 checkReset。 */
export function resetAttributes(state: CharacterState, classDef: ClassDef, creation: Attributes, extra: Attributes): CharacterState {
  const attributes = mapAttributes(key => classDef.attributes[key] + creation[key] + extra[key])
  const derived = deriveStats(attributes, state.level, classDef)
  return { ...clampVitals(state, derived), attributes, unspentPoints: resetPlan(state, classDef).extraPoints - sumOf(attributeKeys.map(key => extra[key])) }
}

/** 餘燼精華生效：未分配點數與已用顆數各加上一顆的份。上限與等級由呼叫端先檢查。 */
export function useEssence(state: CharacterState): CharacterState {
  return { ...state, unspentPoints: state.unspentPoints + growthRules.pointsPerEssence, essenceUsed: state.essenceUsed + 1 }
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
  return earnedLevelPoints(Math.max(level, highestLevel)) - earnedLevelPoints(Math.max(level - 1, highestLevel))
}

/** 加經驗並處理連升多級；升到沒到過的等級才給屬性點，升級都會 HP/MP 補滿。到達上限後經驗歸零且不再累積。 */
export function grantExperience(state: CharacterState, amount: number, classDef: ClassDef): ExperienceGain {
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
  const derived = deriveStats(state.attributes, level, classDef)
  const highestLevel = Math.max(state.highestLevel, level)
  const pointsGained = earnedLevelPoints(highestLevel) - earnedLevelPoints(state.highestLevel)
  const unspentPoints = state.unspentPoints + pointsGained
  return { state: { ...state, level, highestLevel, exp, unspentPoints, hp: derived.hpMax, mp: derived.mpMax }, levelsReached, credited, pointsGained }
}

/** 自然回復一次：回 HP、MP 的量是衍生數值（含裝備與增益）的 hpRegen、mpRegen，不超過上限；multiplier 放大每次回復的量（安全區）。 */
export function regenerate(state: CharacterState, derived: DerivedStats, multiplier = 1): CharacterState {
  const hp = Math.min(derived.hpMax, state.hp + Math.floor(derived.hpRegen * multiplier))
  const mp = Math.min(derived.mpMax, state.mp + Math.floor(derived.mpRegen * multiplier))
  return hp === state.hp && mp === state.mp ? state : { ...state, hp, mp }
}

/** derived 用 effectiveAttributes（含增益給的臨時屬性）算；attributes 欄位仍是角色自己的屬性。 */
export function characterSnapshot(state: CharacterState, classDef: ClassDef, bonuses: Partial<DerivedStats> = {}, effectiveAttributes: Attributes = state.attributes, reputationTier: ReputationTier = 'neutral'): CharacterSnapshot {
  return Object.freeze({
    ...state,
    reputationTier,
    className: classDef.name,
    attributes: Object.freeze({ ...state.attributes }),
    recoveryRecords: freezeDeep(state.recoveryRecords.map(record => ({ ...record }))),
    derived: Object.freeze(deriveStats(effectiveAttributes, state.level, classDef, bonuses)),
    essenceLimit: growthRules.essenceLimit,
    satietyMax: satietyRules.max,
    satietyLow: state.satiety < satietyRules.lowBelow,
    reset: freezeDeep(resetPlan(state, classDef)),
  })
}
