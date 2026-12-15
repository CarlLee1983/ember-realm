import type { CharacterState } from './character'
import { meleeStats } from './combat'
import { weaponProfile } from './equipment'
import { settleHit, type HitDefender, type HitResult, type IncomingHit } from './hit'
import { activePassives, learnedPassives } from './passives'
import { emit, playerStats, type Session } from './session'
import { breakStealth, wakePlayer } from './status-effects'
import { strengthOf, withShield } from './status'

/** 玩家受擊時的狀態：目前 HP、近戰數值（迴避、防禦與反擊用）、減傷、護盾、手上武器，以及生效中的增益帶來的反應效果（機率加上條件成立的被動加成，上限 1）。 */
function playerDefender(s: Session, state: CharacterState): HitDefender {
  const stats = playerStats(s, state)
  const weaponType = weaponProfile(s.inventory, s.gear).typeId
  const { reactionChanceBonus } = activePassives(learnedPassives(s.skills, s.learned), { hp: state.hp, hpMax: stats.hpMax, weaponType })
  return {
    hp: state.hp,
    hpMax: stats.hpMax,
    stats: meleeStats(stats),
    damageReduction: stats.damageReduction,
    shield: strengthOf(s.playerStatus, 'shield'),
    weaponType,
    reactions: s.buffs.flatMap(({ effect }) => (effect.reaction ? [{ ...effect.reaction, chance: Math.min(1, effect.reaction.chance + reactionChanceBonus) }] : [])),
  }
}

/** 玩家受到一次攻擊的結算（消耗亂數）；只算結果，不改狀態。 */
export function resolveIncoming(s: Session, state: CharacterState, incoming: IncomingHit): HitResult {
  return settleHit(s.random, incoming, playerDefender(s, state))
}

/**
 * 套用結算結果：護盾剩餘量與到期、護盾吸收事件、睡眠被傷害叫醒、隱身被傷害解除（打中就算，不論護盾有沒有吸收完），再扣 HP。
 * 死亡由呼叫端處理（它知道死在誰手上）。耗 HP 的損耗不走這裡，所以不被護盾吸收，也不叫醒睡眠或解除隱身。
 */
export function applyHit(s: Session, state: CharacterState, result: HitResult): CharacterState {
  if (result.damage === 0) return state
  if (result.absorbed > 0) {
    s.playerStatus = withShield(s.playerStatus, result.shield)
    emit(s, { type: 'shield-absorbed', amount: result.absorbed, remaining: result.shield })
    if (result.shield === 0) emit(s, { type: 'status-ended', target: { kind: 'player' }, status: 'shield' })
  }
  wakePlayer(s)
  breakStealth(s)
  return { ...state, hp: Math.max(0, state.hp - (result.damage - result.absorbed)) }
}
