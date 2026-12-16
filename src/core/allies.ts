import type { SkillDef } from '../data/skills'
import { centerOf, inShape, singleShape } from './area'
import { effectiveStats } from './companion-stats'
import type { CompanionState } from './companions'
import type { Session } from './session'
import { chebyshev } from './sight'

/** 友方技能的受益者：玩家，或某隻同伴（編號）。 */
export type AllyId = 'player' | number

/** 使用者指定的對象：同伴編號、'self'（只對自己），或沒指定（走預設規則，見 SkillDef.beneficiary）。 */
export type AllyChoice = number | 'self' | undefined

export type AllyResolution = { readonly ok: true; readonly allies: readonly AllyId[] } | { readonly ok: false; readonly reason: 'companion-not-found' }

/** 血量比例最低的同伴（同比例取編號小的）；placedOnly 時只看已出現在場上的。 */
function lowestRatio(s: Session, placedOnly: boolean): CompanionState | undefined {
  return s.companions
    .filter(companion => companion.placed || !placedOnly)
    .map(companion => ({ companion, ratio: companion.hp / effectiveStats(s, companion).maxHp }))
    .sort((a, b) => a.ratio - b.ratio || a.companion.id - b.companion.id)[0]?.companion
}

/**
 * 友方技能（見 SkillDef.beneficiary）這次要作用在誰，依結算順序：玩家最先，同伴依編號由小到大。
 * 指定同伴編號只對那一隻（不存在就 companion-not-found）、指定 self 只對自己；沒指定時，單體是血量比例最低的同伴（沒有同伴就是自己），
 * 範圍用技能的 shape（以施放者、或預設對象——血量比例最低的已出現同伴——為中心，沒有同伴就是自己），
 * 在施放當下一次選定，不是持續判定；超過 maxTargets 時玩家先算，同伴依到中心的距離由近到遠、再依編號取前面的。
 */
export function resolveAllies(s: Session, skill: SkillDef, choice: AllyChoice): AllyResolution {
  if (choice === 'self') return { ok: true, allies: ['player'] }
  if (typeof choice === 'number') return s.companions.some(companion => companion.id === choice) ? { ok: true, allies: [choice] } : { ok: false, reason: 'companion-not-found' }
  const shape = skill.shape ?? singleShape
  if (shape.kind === 'single') return { ok: true, allies: [lowestRatio(s, false)?.id ?? 'player'] }
  const caster = s.player.position
  const aim = lowestRatio(s, true)?.position ?? caster
  const center = centerOf(shape, caster, aim)
  const companions = s.companions
    .filter(companion => companion.placed && inShape(shape, caster, aim, companion.position))
    .sort((a, b) => chebyshev(center, a.position) - chebyshev(center, b.position) || a.id - b.id)
  const withPlayer = inShape(shape, caster, aim, caster)
  const kept = companions.slice(0, Math.max(0, shape.maxTargets - (withPlayer ? 1 : 0))).map(companion => companion.id)
  return { ok: true, allies: [...(withPlayer ? ['player' as const] : []), ...kept.sort((a, b) => a - b)] }
}
