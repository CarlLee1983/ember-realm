import { effectiveStats } from './companion-stats'
import { freezeDeep } from './events'
import { buffSnapshots, type BuffSnapshot } from './skills'
import { strengthOf } from './status'
import type { CompanionMode, CompanionState } from './companions'
import type { Session } from './session'

export interface CompanionSnapshot {
  readonly id: number
  readonly kind: string
  readonly name: string
  /** 雇用它的條目 id（傭兵）；召喚物為 null。 */
  readonly hireId: string | null
  /** 美術借用的怪物種類 id。 */
  readonly art: string
  /** 待生成（附近沒有空格）時是玩家生成當下的位置，畫面不畫。 */
  readonly x: number
  readonly y: number
  readonly hp: number
  readonly maxHp: number
  readonly mode: CompanionMode
  /** 正在打的怪物編號；沒有為 null。 */
  readonly target: number | null
  readonly pending: boolean
  /** 距離時限結束還有多久；沒有時限為 null。 */
  readonly remainingMs: number | null
  /** 佔用的名額格數。 */
  readonly slots: number
  /** 身上的增益與剩餘時間（圖示用）。 */
  readonly buffs: readonly BuffSnapshot[]
  /** 護盾還能吸收多少；沒有為 0。 */
  readonly shield: number
}

const snapshotOf = (s: Session, companion: CompanionState): CompanionSnapshot =>
  freezeDeep({
    id: companion.id,
    kind: companion.kind,
    name: companion.kindData.name,
    hireId: companion.hireId,
    art: companion.kindData.art,
    x: companion.position.x,
    y: companion.position.y,
    hp: companion.hp,
    maxHp: effectiveStats(s, companion).maxHp,
    mode: companion.mode,
    target: companion.target,
    pending: !companion.placed,
    remainingMs: companion.expiresAt === null ? null : companion.expiresAt - s.timeMs,
    slots: companion.kindData.slots,
    buffs: buffSnapshots(companion.buffs, s.timeMs),
    shield: strengthOf(companion.status, 'shield'),
  })

export function companionSnapshots(s: Session): readonly CompanionSnapshot[] {
  return Object.freeze(s.companions.map(companion => snapshotOf(s, companion)))
}
