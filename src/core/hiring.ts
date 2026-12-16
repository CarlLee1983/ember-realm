import type { HireStance } from '../data/mercenaries'
import type { CommandResult } from './commands/types'
import { companionKindOf, replaceCompanion, spawnCompanion } from './companions'
import { companionSlotsOf } from './companion-slots'
import { npcInReach } from './npcs'
import { priceFactors } from './reputation'
import { emit, type Session } from './session'
import { adjustedPrice } from './shop'

/** 站在招募官旁，用金幣雇用它名單上的一個條目；同種已雇用就是續約。 */
export type HireCommand = { readonly type: 'hire'; readonly entryId: string }

/**
 * level-too-low：低於條目的最低等級；other-mercenary：已有別種傭兵（要先解散，同時上限見 hireRules）；
 * companion-slots-full：名額裝不下（續約不佔新名額）；insufficient-gold：金幣不夠。檢查順序即這個排列。
 */
export type HireRejection = 'level-too-low' | 'other-mercenary' | 'companion-slots-full' | 'insufficient-gold'

/** 招募官視窗的一列（快照 `NpcSnapshot.hires`）：價格已含聲望調整，blocked 是現在不能雇用的原因（可以雇用為 null）。 */
export interface HireOffer {
  readonly id: string
  readonly name: string
  readonly stance: HireStance
  /** 射程；近戰是 1。 */
  readonly range: number
  readonly minLevel: number
  readonly price: number
  readonly durationMs: number
  readonly slots: number
  /** 這個條目的傭兵還在契約中：雇用就是續約。 */
  readonly renewal: boolean
  readonly blocked: HireRejection | null
}

type Entry = Session['hireEntries'][string]

const priceOf = (s: Session, entry: Entry, reputation: number) => adjustedPrice(entry.price, priceFactors(s.reputationRules, reputation).buy)

/** 現在能不能雇用這個條目：等級、其他傭兵、名額（續約不佔新名額）、金幣依序檢查；雇用指令與招募官視窗共用。 */
function refusalOf(s: Session, entryId: string, entry: Entry, level: number, price: number): HireRejection | null {
  if (level < entry.minLevel) return 'level-too-low'
  const hired = s.companions.filter(companion => companion.hireId !== null)
  if (!hired.some(companion => companion.hireId === entryId)) {
    if (hired.length >= s.hireRules.limit) return 'other-mercenary'
    const { used, total } = companionSlotsOf(s)
    if (used + companionKindOf(s, entry.kind).slots > total) return 'companion-slots-full'
  }
  return price > s.inventory.gold ? 'insufficient-gold' : null
}

/** 招募官名單上每個條目現在的樣子（給畫面列表）；還沒建角時是空的。 */
export function hireOffersOf(s: Session, offers: readonly string[]): readonly HireOffer[] {
  const { character } = s
  if (!character) return []
  return offers.flatMap(id => {
    const entry = s.hireEntries[id]
    if (!entry) return []
    const kind = companionKindOf(s, entry.kind)
    const price = priceOf(s, entry, character.reputation)
    return [{ id, name: kind.name, stance: entry.stance, range: kind.range ?? 1, minLevel: entry.minLevel, price, durationMs: entry.durationMs, slots: kind.slots, renewal: s.companions.some(companion => companion.hireId === id), blocked: refusalOf(s, id, entry, character.level, price) }]
  })
}

/**
 * 雇用：站在招募官旁、條目在它的名單上才成立（否則 out-of-reach、not-for-sale），再依 HireRejection 的順序檢查。
 * 成交扣金幣（聲望調整後的價格，不隨金幣倍率變）、發 hired，新雇用生成同伴（強度是條目的階級），續約只把剩餘時間重設為整份、HP 不回補，最後發 save-due。
 */
export function hire(s: Session, { entryId }: HireCommand): CommandResult {
  const { character } = s
  if (!character) return { ok: false, reason: 'no-character' }
  const recruiter = npcInReach(s.map, s.player.position, 'recruiter')
  if (!recruiter) return { ok: false, reason: 'out-of-reach' }
  const entry = s.hireEntries[entryId]
  if (!entry || !recruiter.offers.includes(entryId)) return { ok: false, reason: 'not-for-sale' }
  const price = priceOf(s, entry, character.reputation)
  const refused = refusalOf(s, entryId, entry, character.level, price)
  if (refused) return { ok: false, reason: refused }
  s.inventory = { ...s.inventory, gold: s.inventory.gold - price }
  const expiresAt = s.timeMs + entry.durationMs
  const held = s.companions.find(companion => companion.hireId === entryId)
  emit(s, { type: 'hired', entryId, kind: entry.kind, name: companionKindOf(s, entry.kind).name, gold: price, renewed: held !== undefined })
  if (held) replaceCompanion(s, { ...held, expiresAt })
  else spawnCompanion(s, { kind: entry.kind, power: entry.tier, skillId: null, hireId: entryId, expiresAt })
  emit(s, { type: 'save-due' })
  return { ok: true }
}
