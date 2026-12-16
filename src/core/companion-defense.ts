import { emit, type Session } from './session'
import { companionRef, removeCompanion, replaceCompanion, saveIfHired, type CompanionState } from './companions'
import { damageReductionOf, effectiveStats } from './companion-stats'
import { settleHit, type HitDefender, type HitResult, type IncomingHit } from './hit'
import { strengthOf, withShield } from './status'

/** 同伴受擊時的狀態：近戰數值（迴避與防禦，含增益）、增益給的百分比減傷、護盾；沒有反應效果。 */
function companionDefender(s: Session, companion: CompanionState): HitDefender {
  const { maxHp, attack, defense, hit, dodge } = effectiveStats(s, companion)
  return { hp: companion.hp, hpMax: maxHp, stats: { attack, defense, hit, dodge }, damageReduction: damageReductionOf(companion), shield: strengthOf(companion.status, 'shield'), weaponType: null, reactions: [] }
}

/** 同伴受到一次攻擊的結算（消耗亂數）；與玩家同一個受擊函式，只算結果，不改狀態。 */
export function resolveOnCompanion(s: Session, companion: CompanionState, incoming: IncomingHit): HitResult {
  return settleHit(s.random, incoming, companionDefender(s, companion))
}

/** 套用結算結果：護盾剩餘量，再扣 HP；HP 歸零就移除並發 companion-died（不掉寶、不給經驗）。 */
export function applyOnCompanion(s: Session, companion: CompanionState, result: HitResult) {
  if (result.damage === 0) return
  const hp = Math.max(0, companion.hp - (result.damage - result.absorbed))
  if (hp === 0) {
    removeCompanion(s, companion.id)
    emit(s, { type: 'companion-died', ...companionRef(companion) })
    saveIfHired(s, companion)
    return
  }
  replaceCompanion(s, { ...companion, hp, status: result.absorbed > 0 ? withShield(companion.status, result.shield) : companion.status })
}
