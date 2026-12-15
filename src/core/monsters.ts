import { monsterRules, type MonsterKind, type MonsterKinds } from '../data/monsters'
import { inSafeZone, isWalkable, type GameMap, type Point, type Tile } from './map'
import type { Mover } from './movement'
import { noStatus, slowPercent, statusSnapshots, type StatusSnapshot, type StatusState } from './status'

/** 被動怪平時 idle，被攻擊後 aggro（鎖定玩家追擊並反擊）；放棄追擊後 returning（走回生成點，不理會玩家）。 */
export type MonsterMode = 'idle' | 'aggro' | 'returning'

/** 核心內部的怪物狀態；每次變化都產生新物件，外部拿到的是 MonsterSnapshot。 */
export interface MonsterState extends Mover {
  /** 生成點的序號 + 1；同一個生成點重生時沿用同一個 id。 */
  readonly id: number
  /** 種類 id，對應 src/data/monsters.ts 的鍵。 */
  readonly kind: string
  readonly kindData: MonsterKind
  /** 生成點所在格：追擊距離從這裡算，放棄後也走回這裡。 */
  readonly home: Tile
  readonly hp: number
  readonly mode: MonsterMode
  readonly nextAttackAt: number
  /** 各法術（依 kindData.spells 的順序）冷卻結束的時間；沒給的就是可以放。 */
  readonly spellReadyAt: readonly number[]
  /** 身上的狀態；不存檔，重生就乾淨。 */
  readonly status: StatusState
}

export interface MonsterSnapshot extends Point {
  readonly id: number
  readonly kind: string
  readonly name: string
  readonly behaviour: MonsterKind['behaviour']
  /** 溫馴生物：不主動攻擊，只有明確點選才會成為目標（畫面據此標示，bot 據此排除）。 */
  readonly tame: boolean
  readonly hp: number
  readonly maxHp: number
  readonly mode: MonsterMode
  readonly statuses: readonly StatusSnapshot[]
}

/** 生成第 index 個生成點的怪物；重生時 at 是生成點附近的空格，預設就在生成點上。 */
export function spawnMonster(map: GameMap, kinds: MonsterKinds, index: number, at?: Tile): MonsterState {
  const spawn = map.monsterSpawns[index]
  const kindData = spawn && kinds[spawn.kind]
  if (!spawn || !kindData) throw new Error(`未知的怪物種類：${spawn?.kind}`)
  const start = at ?? spawn.at
  return {
    id: index + 1,
    kind: spawn.kind,
    kindData,
    home: { x: spawn.at.x, y: spawn.at.y },
    hp: kindData.maxHp,
    position: { x: start.x, y: start.y },
    route: [],
    chaseGoal: null,
    mode: 'idle',
    nextAttackAt: 0,
    spellReadyAt: [],
    status: noStatus,
  }
}

export function spawnMonsters(map: GameMap, kinds: MonsterKinds): MonsterState[] {
  return map.monsterSpawns.map((_, index) => spawnMonster(map, kinds, index))
}

/** 離 home 最近的空格（含 home 本身）：可通行、不在安全區、沒有 NPC、不在 occupied 裡；半徑內都沒有就是 null。 */
export function freeTileNear(map: GameMap, home: Tile, occupied: readonly Tile[]): Tile | null {
  const radius = monsterRules.respawnSearchRadius
  const candidates: Tile[] = []
  for (let y = home.y - radius; y <= home.y + radius; y++) {
    for (let x = home.x - radius; x <= home.x + radius; x++) {
      const tile = { x, y }
      const blocked = !isWalkable(map, tile) || inSafeZone(map, tile) || map.npcs.some(npc => npc.at.x === x && npc.at.y === y)
      if (!blocked && !occupied.some(other => other.x === x && other.y === y)) candidates.push(tile)
    }
  }
  const away = (tile: Tile) => (tile.x - home.x) ** 2 + (tile.y - home.y) ** 2
  return candidates.sort((a, b) => away(a) - away(b) || a.y - b.y || a.x - b.x)[0] ?? null
}

/** 被攻擊：idle 的怪鎖定玩家，並從此刻起算自己的出手間隔；已在追擊或正在回家的不變。 */
export function provoke(monster: MonsterState, timeMs: number): MonsterState {
  return monster.mode === 'idle' ? { ...monster, mode: 'aggro', nextAttackAt: timeMs + monster.kindData.attackIntervalMs } : monster
}

/** 解除鎖定，停在原地。 */
export function calm(monster: MonsterState): MonsterState {
  return { ...monster, mode: 'idle', route: [], chaseGoal: null }
}

/** 放棄追擊：走回生成點，路上不理會玩家。 */
export function giveUp(monster: MonsterState): MonsterState {
  return { ...monster, mode: 'returning', route: [], chaseGoal: null }
}

export function damaged(monster: MonsterState, amount: number): MonsterState {
  return { ...monster, hp: monster.hp - amount }
}

/** 移動與攻擊的速度比例（1 是原速）：減速拉長移動與攻擊間隔。 */
export function speedFactor(monster: MonsterState): number {
  return (100 - slowPercent(monster.status)) / 100
}

/** 出手後排下一次出手的時間；減速時間隔變長。 */
export function attacked(monster: MonsterState, timeMs: number): MonsterState {
  return { ...monster, nextAttackAt: timeMs + Math.round(monster.kindData.attackIntervalMs / speedFactor(monster)) }
}

export function monsterSnapshot(monster: MonsterState, now: number): MonsterSnapshot {
  return Object.freeze({
    id: monster.id,
    kind: monster.kind,
    name: monster.kindData.name,
    behaviour: monster.kindData.behaviour,
    tame: monster.kindData.tame === true,
    hp: monster.hp,
    maxHp: monster.kindData.maxHp,
    x: monster.position.x,
    y: monster.position.y,
    mode: monster.mode,
    statuses: statusSnapshots(monster.status, now),
  })
}
