import { leashRangeOf, provoke, type MonsterState } from './monsters'
import { inSafeZone, type Point } from './map'
import type { CompanionState } from './companions'
import type { Session } from './session'
import { chebyshev } from './sight'
import { hasStatus } from './status'

/** 怪物這一步攻擊的對象：同伴，或玩家（companion 為 null）；point 是對象所在位置。 */
export interface Aim {
  readonly companion: CompanionState | null
  readonly point: Point
}

/** 同伴夠格當目標：已出現、不在安全區、沒有離怪物的追擊範圍太遠。 */
function eligible(s: Session, monster: MonsterState, companion: CompanionState): boolean {
  return companion.placed && !inSafeZone(s.map, companion.position) && Math.hypot(companion.position.x - monster.home.x, companion.position.y - monster.home.y) <= leashRangeOf(monster.kindData)
}

export function aimOf(s: Session, monster: MonsterState): Aim {
  const companion = monster.target === null ? undefined : s.companions.find(other => other.id === monster.target && other.placed)
  return companion ? { companion, point: companion.position } : { companion: null, point: s.player.position }
}

/** 玩家與夠格的同伴中最近的一個（切比雪夫距離；一樣近取玩家，再取編號小的同伴）；玩家站在安全區不算；都沒有為 null（交給既有的放棄追擊規則）。 */
function nearestTarget(s: Session, monster: MonsterState): number | null {
  const candidates = [
    ...(inSafeZone(s.map, s.player.position) ? [] : [{ id: null, distance: chebyshev(monster.position, s.player.position), order: 0 }]),
    ...s.companions.filter(companion => eligible(s, monster, companion)).map(companion => ({ id: companion.id, distance: chebyshev(monster.position, companion.position), order: companion.id })),
  ]
  return candidates.sort((a, b) => a.distance - b.distance || a.order - b.order)[0]?.id ?? null
}

/**
 * 指定怪物的目標（嘲諷等效果經由這裡改寫，companionId 為 null 是玩家）：閒置的怪物被拉動、開始追擊（與被範圍技能打到的被動怪相同）；
 * 返回中或已進安全區的怪物不受影響，原樣回傳；指定的同伴不存在或還沒出現也不受影響。黏著與重選規則見 chooseTarget。
 */
export function assignTarget(s: Session, monster: MonsterState, companionId: number | null): MonsterState {
  if (!retargetable(s, monster)) return monster
  if (companionId !== null && !s.companions.some(companion => companion.id === companionId && companion.placed)) return monster
  return { ...provoke(monster, s.timeMs), target: companionId, hitBy: null }
}

/** 怪物現在能被改寫目標：不在返回中、也不在安全區內。 */
export function retargetable(s: Session, monster: MonsterState): boolean {
  return monster.mode !== 'returning' && !inSafeZone(s.map, monster.position)
}

/**
 * 追擊中的怪物選這一步的目標（確定性，不取亂數；沒有同伴時什麼都不做）：
 * 目標是同伴而且仍夠格就黏著不變；同伴死亡、進安全區、離開追擊範圍，或玩家進了安全區，就從玩家與夠格的同伴中重選最近者；
 * 目標是玩家時，被同伴打到（hitBy）而且該同伴比玩家更近（嚴格小於）就轉向那隻同伴。hitBy 用過就清掉。
 * 身上有嘲諷時目標固定是玩家，不被「同伴更近」搶走；時間到了（狀態結束）才回到上面的一般選取。
 */
export function chooseTarget(s: Session, monster: MonsterState): MonsterState {
  if (monster.mode !== 'aggro') return monster
  if (hasStatus(monster.status, 'taunt')) return monster.target === null && monster.hitBy === null ? monster : { ...monster, target: null, hitBy: null }
  if (s.companions.length === 0) return monster
  const current = monster.target === null ? undefined : s.companions.find(other => other.id === monster.target)
  if (current && eligible(s, monster, current)) return monster.hitBy === null ? monster : { ...monster, hitBy: null }
  if (monster.target !== null || inSafeZone(s.map, s.player.position)) return { ...monster, target: nearestTarget(s, monster), hitBy: null }
  const hitter = monster.hitBy === null ? undefined : s.companions.find(other => other.id === monster.hitBy)
  const turns = hitter !== undefined && eligible(s, monster, hitter) && chebyshev(monster.position, hitter.position) < chebyshev(monster.position, s.player.position)
  return { ...monster, target: turns ? hitter.id : null, hitBy: null }
}
