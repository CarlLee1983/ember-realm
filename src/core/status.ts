import type { StatusBonus } from '../data/skills'
import { controlStatuses, magicResistReductionCap, magicResistReductions, statusRules, type StatusKind } from '../data/status'
import { stepValue } from './stats'

export { type HarmfulStatus, type StatusKind } from '../data/status'

/** 一個生效中的狀態；護盾的強度是還剩多少吸收量。 */
export interface StatusEntry {
  readonly kind: StatusKind
  /** 減速的百分比、持續傷害每次的傷害、護盾剩餘吸收量；其他狀態為 0。可堆疊的狀態是單層的強度（總強度 = 層數乘它）。 */
  readonly strength: number
  /** 層數：只有施加時資料給了 maxStacks 的狀態會疊，其餘恆為 1。 */
  readonly stacks: number
  /** 結束的模擬時間（毫秒）。 */
  readonly endsAt: number
  /** 持續傷害下一次結算的時間；其他狀態為 0。 */
  readonly nextTickAt: number
  /** 形態的 id；只有形態狀態（kind 為 'form'）帶。 */
  readonly formId?: string
}

/** 玩家或怪物身上的全部狀態；狀態與冷卻、增益一樣不存檔。protectedUntil 之前不吃控制類狀態。 */
export interface StatusState {
  readonly entries: readonly StatusEntry[]
  readonly protectedUntil: number
}

export interface StatusSnapshot {
  readonly kind: StatusKind
  /** 總強度（層數乘單層強度）。 */
  readonly strength: number
  readonly stacks: number
  readonly remainingMs: number
}

export const noStatus: StatusState = { entries: [], protectedUntil: 0 }

const isControl = (kind: StatusKind) => controlStatuses.includes(kind)

/** 魔法抗性值對應的減免百分比（0 到上限）；魔法傷害與狀態成功率共用。 */
export function magicResistReduction(magicResist: number): number {
  return Math.min(magicResistReductionCap, stepValue(magicResistReductions, magicResist))
}

/** 狀態成功的機率（0 到 1）：基礎成功率減去魔法抗性減免與該狀態的抗性，夾在上下限之間。 */
export function successChance(basePercent: number, magicResist: number, statusResist: number): number {
  const percent = basePercent - magicResistReduction(magicResist) - statusResist
  return Math.min(statusRules.successMax, Math.max(statusRules.successMin, percent)) / 100
}

/** 總強度：單層強度乘層數（不可堆疊的狀態層數為 1）；沒有這個狀態為 0。 */
export function strengthOf(state: StatusState, kind: StatusKind): number {
  const entry = state.entries.find(other => other.kind === kind)
  return entry ? entry.strength * entry.stacks : 0
}

/** 層數；沒有這個狀態為 0。 */
export function stacksOf(state: StatusState, kind: StatusKind): number {
  return state.entries.find(entry => entry.kind === kind)?.stacks ?? 0
}

/**
 * 條件加成的傷害倍率（見 StatusBonus）：身上有這個狀態（形態要是指定的那個）就是 multiplier 加 perStack 乘層數，沒有就是 1。
 */
export function bonusMultiplier(state: StatusState, bonus: StatusBonus | undefined): number {
  const entry = bonus && state.entries.find(other => other.kind === bonus.status && (bonus.formId === undefined || other.formId === bonus.formId))
  return bonus && entry ? bonus.multiplier + (bonus.perStack ?? 0) * entry.stacks : 1
}

export function hasStatus(state: StatusState, kind: StatusKind): boolean {
  return state.entries.some(entry => entry.kind === kind)
}

/** 無法行動：暈眩、束縛、冰凍、睡眠任何一個生效中。 */
export function isControlled(state: StatusState): boolean {
  return state.entries.some(entry => isControl(entry.kind))
}

/** 減速的百分比（沒有減速為 0）。 */
export function slowPercent(state: StatusState): number {
  return strengthOf(state, 'slow')
}

/**
 * 掛上狀態：同種已存在就刷新結束時間並取較強的強度；沒給 maxStacks 的不疊層，給了的層數加 stackGain（預設一層，到 maxStacks 為止）、持續時間照樣刷新。
 * 控制類在保護時間內掛不上去，回傳 null。
 */
export function inflict(state: StatusState, kind: StatusKind, strength: number, durationMs: number, now: number, maxStacks?: number, stackGain = 1): StatusState | null {
  if (isControl(kind) && now < state.protectedUntil) return null
  const current = state.entries.find(entry => entry.kind === kind)
  const entry: StatusEntry = {
    kind,
    strength: Math.max(strength, current?.strength ?? 0),
    stacks: maxStacks === undefined ? 1 : Math.min(maxStacks, (current?.stacks ?? 0) + stackGain),
    endsAt: now + durationMs,
    nextTickAt: kind === 'dot' ? (current?.nextTickAt ?? now + statusRules.dotIntervalMs) : 0,
  }
  return { ...state, entries: current ? state.entries.map(other => (other === current ? entry : other)) : [...state.entries, entry] }
}

/** 移除一個狀態；控制類結束時開始保護時間。沒有這個狀態就原樣回傳。 */
export function dissolve(state: StatusState, kind: StatusKind, now: number): StatusState {
  if (!hasStatus(state, kind)) return state
  return {
    entries: state.entries.filter(entry => entry.kind !== kind),
    protectedUntil: isControl(kind) ? now + statusRules.controlProtectionMs : state.protectedUntil,
  }
}

/** 護盾被吸收後的剩餘量；吸收完就移除。 */
export function withShield(state: StatusState, remaining: number): StatusState {
  if (remaining <= 0) return { ...state, entries: state.entries.filter(entry => entry.kind !== 'shield') }
  return { ...state, entries: state.entries.map(entry => (entry.kind === 'shield' ? { ...entry, strength: remaining } : entry)) }
}

/** 到期的狀態（含它們的種類，依掛上的順序）；控制類到期時開始保護時間。 */
export function expire(state: StatusState, now: number): { readonly state: StatusState; readonly ended: readonly StatusKind[] } {
  const ended = state.entries.filter(entry => now >= entry.endsAt).map(entry => entry.kind)
  return { state: ended.reduce((current, kind) => dissolve(current, kind, now), state), ended }
}

/** 到了結算時間的持續傷害：回傳這一步總共要扣的傷害與推進過下次結算時間的狀態。 */
export function dueDamage(state: StatusState, now: number): { readonly state: StatusState; readonly damage: number } {
  let damage = 0
  const entries = state.entries.map(entry => {
    if (entry.kind !== 'dot') return entry
    let nextTickAt = entry.nextTickAt
    while (now >= nextTickAt && nextTickAt <= entry.endsAt) {
      damage += entry.strength * entry.stacks
      nextTickAt += statusRules.dotIntervalMs
    }
    return nextTickAt === entry.nextTickAt ? entry : { ...entry, nextTickAt }
  })
  return { state: damage === 0 ? state : { ...state, entries }, damage }
}

export function statusSnapshots(state: StatusState, now: number): readonly StatusSnapshot[] {
  return Object.freeze(state.entries.map(({ kind, strength, stacks, endsAt }) => Object.freeze({ kind, strength: strength * stacks, stacks, remainingMs: endsAt - now })))
}
