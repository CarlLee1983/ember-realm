import type { CompanionKinds, CompanionRules, CompanionSlotRules } from '../data/companions'
import type { Skills } from '../data/skills'

const positiveInteger = (value: number) => Number.isInteger(value) && value >= 1

interface CompanionData {
  readonly kinds: CompanionKinds
  readonly rules: CompanionRules
  readonly slotRules: CompanionSlotRules
  readonly skills: Skills
}

/** 開局檢查同伴資料：種類的欄位、行為規則、名額表（等級嚴格遞增、名額不減），以及召喚技能引用的種類與數量；不合就丟例外。 */
export function checkCompanionData({ kinds, rules, slotRules, skills }: CompanionData): void {
  for (const [id, kind] of Object.entries(kinds)) {
    const { maxHp, attackIntervalMs, moveSpeed, sightRange, leashRange, range, slots, art, growth } = kind
    if (!positiveInteger(maxHp) || !positiveInteger(attackIntervalMs) || !positiveInteger(sightRange) || !positiveInteger(leashRange)) throw new Error(`同伴的 HP、出手間隔、視野與追擊上限要是正整數：${id}`)
    if (!(moveSpeed > 0)) throw new Error(`同伴的移動速度要大於 0：${id}`)
    if (range !== undefined && !positiveInteger(range)) throw new Error(`同伴的射程要是正整數：${id}`)
    if (!positiveInteger(slots)) throw new Error(`同伴佔用的名額要是正整數：${id}`)
    if (art === '') throw new Error(`同伴要有美術 id：${id}`)
    if (Object.values(growth).some(value => value < 0)) throw new Error(`同伴的成長係數不得為負：${id}`)
  }
  if (!positiveInteger(rules.followDistance) || !positiveInteger(rules.teleportDistance) || rules.teleportDistance <= rules.followDistance || !positiveInteger(rules.spawnSearchRadius)) throw new Error('同伴的跟隨距離、瞬移距離與搜尋半徑要是正整數，瞬移距離要大於跟隨距離')
  if (!positiveInteger(rules.regenIntervalMs) || !(rules.regenPercent > 0)) throw new Error('同伴的回復間隔要是正整數、回復百分比要大於 0')
  const { table, hardCap } = slotRules
  if (table[0]?.fromLevel !== 1 || !table.every((step, index) => positiveInteger(step.slots) && (index === 0 || (step.fromLevel > (table[index - 1]?.fromLevel ?? 0) && step.slots >= (table[index - 1]?.slots ?? 0))))) throw new Error('名額表要從 1 級起、等級嚴格遞增、名額不遞減')
  if (!positiveInteger(hardCap) || hardCap < (table.at(-1)?.slots ?? 0)) throw new Error('名額硬上限要是正整數，不小於名額表的最大值')
  for (const [id, { effect }] of Object.entries(skills)) {
    if (effect.kind !== 'summon') continue
    if (!kinds[effect.companionKind]) throw new Error(`召喚技能引用了未知的同伴種類：${id} → ${effect.companionKind}`)
    if (!positiveInteger(effect.count) || !positiveInteger(effect.durationMs)) throw new Error(`召喚的數量與時限要是正整數：${id}`)
  }
}
