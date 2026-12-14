import type { MonsterKind, MonsterKinds } from '../data/monsters'
import type { GameMap, Point } from './map'
import type { Mover } from './movement'

/** 被動怪平時 idle，被攻擊後 aggro（鎖定玩家追擊並反擊）。 */
export type MonsterMode = 'idle' | 'aggro'

/** 核心內部的怪物狀態；每次變化都產生新物件，外部拿到的是 MonsterSnapshot。 */
export interface MonsterState extends Mover {
  readonly id: number
  /** 種類 id，對應 src/data/monsters.ts 的鍵。 */
  readonly kind: string
  readonly kindData: MonsterKind
  readonly hp: number
  readonly mode: MonsterMode
  readonly nextAttackAt: number
}

export interface MonsterSnapshot extends Point {
  readonly id: number
  readonly kind: string
  readonly name: string
  readonly hp: number
  readonly maxHp: number
  readonly mode: MonsterMode
}

export function spawnMonsters(map: GameMap, kinds: MonsterKinds): MonsterState[] {
  return map.monsterSpawns.map(({ kind, at }, index) => {
    const kindData = kinds[kind]
    if (!kindData) throw new Error(`未知的怪物種類：${kind}`)
    return {
      id: index + 1,
      kind,
      kindData,
      hp: kindData.maxHp,
      position: { x: at.x, y: at.y },
      route: [],
      chaseGoal: null,
      mode: 'idle',
      nextAttackAt: 0,
    }
  })
}

/** 被攻擊：idle 的怪鎖定玩家，並從此刻起算自己的出手間隔。 */
export function provoke(monster: MonsterState, timeMs: number): MonsterState {
  return monster.mode === 'aggro' ? monster : { ...monster, mode: 'aggro', nextAttackAt: timeMs + monster.kindData.attackIntervalMs }
}

/** 解除鎖定，停在原地。 */
export function calm(monster: MonsterState): MonsterState {
  return { ...monster, mode: 'idle', route: [], chaseGoal: null }
}

export function damaged(monster: MonsterState, amount: number): MonsterState {
  return { ...monster, hp: monster.hp - amount }
}

/** 出手後排下一次出手的時間。 */
export function attacked(monster: MonsterState, timeMs: number): MonsterState {
  return { ...monster, nextAttackAt: timeMs + monster.kindData.attackIntervalMs }
}

export function monsterSnapshot(monster: MonsterState): MonsterSnapshot {
  return Object.freeze({
    id: monster.id,
    kind: monster.kind,
    name: monster.kindData.name,
    hp: monster.hp,
    maxHp: monster.kindData.maxHp,
    x: monster.position.x,
    y: monster.position.y,
    mode: monster.mode,
  })
}
