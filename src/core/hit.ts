import { combatCoefficients } from '../data/combat'
import type { ReactionEffect } from '../data/skills'
import { rollAttack, rollDamage, type CombatStats } from './combat'
import type { Random } from './random'

/** 一次受到的攻擊：物理攻擊要判命中與迴避、吃防禦；魔法傷害必中、不吃防禦也不判迴避（傷害已由呼叫端算好）。 */
export type IncomingHit =
  | { readonly kind: 'physical'; readonly attacker: CombatStats; /** 相鄰的近戰攻擊才可能觸發反應。 */ readonly melee: boolean; /** 防禦扣完之後的傷害倍數（怪物的物理技能）；沒給是 1。 */ readonly damageMultiplier?: number }
  | { readonly kind: 'magic'; readonly damage: number }

/** 受擊的一方；玩家與（之後的）同伴都組出這個形狀交給 settleHit。 */
export interface HitDefender {
  readonly hp: number
  readonly hpMax: number
  /** 迴避與防禦；攻擊與命中是反擊時它自己的近戰數值。 */
  readonly stats: CombatStats
  /** 百分比減傷（百分點，已套過上限）。 */
  readonly damageReduction: number
  /** 護盾剩餘吸收量。 */
  readonly shield: number
  /** 手上武器的類型；徒手為 null。 */
  readonly weaponType: string | null
  readonly reactions: readonly ReactionEffect[]
}

export interface HitResult {
  /** 這次攻擊有沒有打到（被反應迴避也算沒打到）。 */
  readonly hit: boolean
  /** 防禦與減傷之後、護盾吸收之前的傷害。 */
  readonly damage: number
  readonly absorbed: number
  /** 護盾剩餘吸收量。 */
  readonly shield: number
  /** 反應觸發的反擊傷害；沒有反擊為 null。 */
  readonly counter: number | null
}

function reactionApplies(reaction: ReactionEffect, defender: HitDefender): boolean {
  if (reaction.hpBelow !== undefined && defender.hp / defender.hpMax >= reaction.hpBelow) return false
  return reaction.weaponTypes === undefined || (defender.weaponType !== null && reaction.weaponTypes.includes(defender.weaponType))
}

/** 反應（目前只有迴避加反擊）：符合條件的依序各抽一次觸發，第一個觸發的生效，一次受擊最多一次。 */
function reactTo(random: Random, attacker: CombatStats, defender: HitDefender): number | null {
  for (const reaction of defender.reactions.filter(candidate => reactionApplies(candidate, defender))) {
    if (random() >= reaction.chance) continue
    return Math.round(rollDamage(random, defender.stats, attacker) * reaction.counterMultiplier)
  }
  return null
}

const reduced = (damage: number, percent: number): number => (damage > 0 && percent > 0 ? Math.max(combatCoefficients.minDamage, Math.round((damage * (100 - percent)) / 100)) : damage)

/**
 * 受擊結算，順序固定：命中、迴避、反應（反擊）、固定防禦、百分比減傷、護盾吸收；扣 HP 由呼叫端依 damage − absorbed 做。
 * 亂數順序：命中、傷害浮動（物理攻擊一律取這兩個）、反擊是否觸發、反擊傷害；沒有符合條件的反應，或攻擊沒打到、
 * 不是近戰、是魔法傷害時，後兩個不取（魔法傷害完全不取亂數）。
 */
export function settleHit(random: Random, incoming: IncomingHit, defender: HitDefender): HitResult {
  const unhurt = (counter: number | null): HitResult => ({ hit: false, damage: 0, absorbed: 0, shield: defender.shield, counter })
  let damage: number
  if (incoming.kind === 'magic') {
    damage = incoming.damage
  } else {
    const roll = rollAttack(random, incoming.attacker, defender.stats)
    if (!roll.hit) return unhurt(null)
    const counter = incoming.melee ? reactTo(random, incoming.attacker, defender) : null
    if (counter !== null) return unhurt(counter)
    damage = Math.round(roll.damage * (incoming.damageMultiplier ?? 1))
  }
  const final = reduced(damage, defender.damageReduction)
  const absorbed = Math.min(defender.shield, final)
  return { hit: true, damage: final, absorbed, shield: defender.shield - absorbed, counter: null }
}
