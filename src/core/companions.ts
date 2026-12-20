import type { CompanionKind } from '../data/companions'
import { emit, type Session } from './session'
import { tileOf, type Tile } from './map'
import { freeTilesNear, occupiedByMonster } from './monsters'
import type { Mover } from './movement'
import type { ActiveBuff } from './skills'
import { effectiveStats } from './companion-stats'
import { noStatus, type StatusState } from './status'

/** 跟隨（預設）、攻擊指定的怪、定點待命。 */
export type CompanionMode = 'follow' | 'attack' | 'hold'

/** 玩家對同伴下的指令：dismiss 是解散，其餘切換模式；attack 帶要打的怪物編號。 */
export type CompanionOrder =
  | { readonly kind: 'follow' }
  | { readonly kind: 'hold' }
  | { readonly kind: 'attack'; readonly monsterId: number }
  | { readonly kind: 'dismiss' }

/** companion-not-found：沒有這個編號的同伴（對全部下令時一隻也沒有）；target-not-attackable：攻擊指令的目標不存在，或站在安全區內。 */
export type CompanionRejection = 'companion-not-found' | 'target-not-attackable'

/** 生成時依種類與強度算好的數值，之後不變。 */
export interface CompanionStats {
  readonly maxHp: number
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
}

/** 核心內部的同伴狀態（見 GLOSSARY「同伴」）；每次變化都產生新物件，外部拿到的是 CompanionSnapshot。 */
export interface CompanionState extends Mover {
  /** 依生成順序遞增，同伴行動的順序由小到大。 */
  readonly id: number
  readonly kind: string
  readonly kindData: CompanionKind
  /** 召喚它的技能 id；同一個技能的同伴還活著時重施只刷新時限。 */
  readonly skillId: string | null
  /** 雇用它的條目 id（傭兵，契約時限就是 `expiresAt`）；召喚物為 null。 */
  readonly hireId: string | null
  /** 生成時的強度參數（存檔存它，載入時重算 stats）。 */
  readonly power: number
  readonly stats: CompanionStats
  readonly hp: number
  readonly mode: CompanionMode
  /** 正在打的怪物編號；攻擊指令的目標，或跟隨時自己選的目標。 */
  readonly target: number | null
  /** 交戰中持續受阻才繞行。有剩餘路徑時只在格心複查，換指令、目標或地圖即失效。 */
  readonly detour?: { readonly mode: CompanionMode; readonly target: number | null; readonly goal: Tile; readonly retryAt: number }
  readonly nextAttackAt: number
  /** 時限結束的模擬時間；沒有時限為 null。 */
  readonly expiresAt: number | null
  /** 已經出現在場上；附近沒有空格時是 false（待生成，時限照常遞減，不行動、不佔格、打不到也打不著）。 */
  readonly placed: boolean
  /** 下一次可以在安全區回復的時間；離開安全區就重新計時。 */
  readonly regenAt: number
  /** 身上的護盾；同伴不吃控制與持續傷害，所以這裡只會有護盾。 */
  readonly status: StatusState
  /** 身上的增益（友方技能與號令給的，不隨倍率縮放、不存檔）；同一個技能重施只留新的。 */
  readonly buffs: readonly ActiveBuff[]
}

export interface SpawnRequest {
  readonly kind: string
  /** 強度參數：召喚傳施放者等級；同伴種類的成長係數乘上它。 */
  readonly power: number
  readonly skillId: string | null
  readonly expiresAt: number | null
  /** 雇用傳條目 id，召喚不給。 */
  readonly hireId?: string | null
}

export function companionKindOf(s: Session, id: string): CompanionKind {
  const kind = s.companionKinds[id]
  if (!kind) throw new Error(`同伴種類資料沒有：${id}`)
  return kind
}

/** 基礎值加成長係數乘強度，四捨五入。 */
function statsOf({ maxHp, attack, defense, hit, dodge, growth }: CompanionKind, power: number): CompanionStats {
  const grown = (base: number, per: number) => Math.round(base + per * power)
  return { maxHp: grown(maxHp, growth.hp), attack: grown(attack, growth.attack), defense: grown(defense, growth.defense), hit: grown(hit, growth.hit), dodge: grown(dodge, growth.dodge) }
}

export function replaceCompanion(s: Session, updated: CompanionState) {
  s.companions = s.companions.map(companion => (companion.id === updated.id ? updated : companion))
}

export function removeCompanion(s: Session, id: number) {
  s.hitReactions?.companions.delete(id)
  s.companions = s.companions.filter(companion => companion.id !== id)
}

/** 傭兵的契約結束（解散、到期、死亡）要跟著存檔，接在結束的事件之後；召喚物不存檔。 */
export function saveIfHired(s: Session, { hireId }: CompanionState) {
  if (hireId !== null) emit(s, { type: 'save-due' })
}

export const companionRef = ({ id, kind, kindData }: CompanionState) => ({ companionId: id, kind, name: kindData.name })

/** 場上被占住的格子：玩家、怪物與已出現的同伴（except 這一隻除外）；一格只有一個單位。 */
export function occupiedTiles(s: Session, except: number | null = null): Tile[] {
  return [tileOf(s.player.position), ...s.monsters.flatMap(occupiedByMonster), ...s.companions.filter(other => other.placed && other.id !== except).map(other => tileOf(other.position))]
}

/** 玩家旁最近的空格：在搜尋半徑內、玩家走得到；沒有就是 null。 */
function openTileNear(s: Session, companion: CompanionState): Tile | null {
  const owner = tileOf(s.player.position)
  const options = { radius: s.companionRules.spawnSearchRadius, safeZone: true }
  return freeTilesNear(s.map, owner, occupiedTiles(s, companion.id), options).find(tile => s.companionPathfinder.reaches(owner, tile)) ?? null
}

/**
 * 把同伴放到玩家旁最近的空格（清掉路徑與目標）；沒有空格就變成待生成。原本待生成而這次放得下時發 companion-spawned。
 * 呼叫端負責把回傳的同伴放回清單。
 */
export function settleNear(s: Session, companion: CompanionState): CompanionState {
  const at = openTileNear(s, companion)
  if (!at) return { ...companion, placed: false, route: [], chaseGoal: null, detour: undefined, target: null }
  if (!companion.placed) emit(s, { type: 'companion-spawned', ...companionRef(companion), x: at.x, y: at.y })
  return { ...companion, position: { x: at.x, y: at.y }, route: [], chaseGoal: null, detour: undefined, target: null, placed: true }
}

/** 依種類與強度造出一隻滿 HP、還沒放到場上的同伴（拿下一個編號）。 */
function newCompanion(s: Session, { kind, power, skillId, expiresAt, hireId = null }: SpawnRequest): CompanionState {
  const kindData = companionKindOf(s, kind)
  const stats = statsOf(kindData, power)
  const id = s.nextCompanionId
  s.nextCompanionId += 1
  const bare: CompanionState = {
    id,
    kind,
    kindData,
    skillId,
    hireId,
    power,
    stats,
    hp: stats.maxHp,
    position: { x: s.player.position.x, y: s.player.position.y },
    route: [],
    chaseGoal: null,
    mode: 'follow',
    target: null,
    nextAttackAt: s.timeMs,
    expiresAt,
    placed: false,
    regenAt: s.timeMs + s.companionRules.regenIntervalMs,
    status: noStatus,
    buffs: [],
  }
  return { ...bare, hp: effectiveStats(s, bare).maxHp }
}

/** 生成一隻同伴（召喚與雇用共用的入口，只認種類加強度）：放在玩家旁最近的空格，沒有就待生成。名額由呼叫端先檢查。 */
export function spawnCompanion(s: Session, request: SpawnRequest): CompanionState {
  const settled = settleNear(s, newCompanion(s, request))
  s.companions = [...s.companions, settled]
  return settled
}

/** 載入存檔時放回一隻同伴：HP 夾在 1 到有效最大值之間；不發生成事件（附近沒空格就待生成，之後放得下才發）。 */
export function restoreCompanion(s: Session, request: SpawnRequest, hp: number) {
  const fresh = newCompanion(s, request)
  s.companions = [...s.companions, settleNear(s, { ...fresh, hp: Math.max(1, Math.min(hp, fresh.hp)), placed: true })]
}

/** 換地圖、回城、傳送與死亡重生之後：所有同伴（編號小到大）一起出現在玩家旁；放不下的待生成。 */
export function carryCompanions(s: Session) {
  for (const { id } of s.companions) {
    const companion = s.companions.find(other => other.id === id)
    if (companion) replaceCompanion(s, settleNear(s, companion))
  }
}

export function dismissCompanion(s: Session, companion: CompanionState, reason: 'command' | 'owner-died') {
  removeCompanion(s, companion.id)
  emit(s, { type: 'companion-dismissed', ...companionRef(companion), reason })
  saveIfHired(s, companion)
}

/** 玩家死亡：種類資料設定為解散的（召喚物）都解散，其餘（雇用的傭兵）保留。 */
export function dismissOnOwnerDeath(s: Session) {
  for (const companion of s.companions.filter(other => other.kindData.onOwnerDeath === 'dismiss')) dismissCompanion(s, companion, 'owner-died')
}
