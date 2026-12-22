import { monsterRules, type MonsterKind, type MonsterKinds } from '../data/monsters'
import type { HarmfulStatus } from '../data/status'
import { inSafeZone, isWalkable, tileOf, type GameMap, type Point, type Tile } from './map'
import type { Mover } from './movement'
import type { Pathfinder } from './pathfinding'
import { scaledInterval, speedMultiplier } from './speed'
import { noStatus, slowPercent, statusSnapshots, type StatusSnapshot, type StatusState } from './status'

/** 被動怪平時 idle，被攻擊後 aggro（鎖定玩家追擊並反擊）；放棄追擊後 returning（走回生成點，不理會玩家）。 */
export type MonsterMode = 'idle' | 'aggro' | 'returning'

/**
 * 前搖中的法術（見 GLOSSARY「前搖」）：只存在模擬裡、不存檔。aim 是開始施放時鎖定的目標所在格（目標圓的中心、直線的方向），
 * tiles 是開始時算好的預警格子；結算時依當時的位置、用同一個形狀重選目標。
 */
export interface Casting {
  /** 施放的法術在 kindData.spells 裡的序號。 */
  readonly spellIndex: number
  /** 結算的模擬時間（毫秒）。 */
  readonly endsAt: number
  readonly aim: Tile
  readonly tiles: readonly Tile[]
}

/** 核心內部的怪物狀態；每次變化都產生新物件，外部拿到的是 MonsterSnapshot。 */
export interface MonsterState extends Mover {
  /** 生成點的序號 + 1（首領接在一般生成點之後依首領生成點的順序編號）；同一個生成點重生時沿用同一個 id。 */
  readonly id: number
  /** 首領生成點 id（見 GameMap.bossSpawns）；一般怪是 null。重生計時以它為鍵，不走一般怪的重生佇列。 */
  readonly bossSpawnId: string | null
  /** 種類 id，對應 src/data/monsters.ts 的鍵。 */
  readonly kind: string
  readonly kindData: MonsterKind
  /** 生成點所在格：追擊距離從這裡算，放棄後也走回這裡。 */
  readonly home: Tile
  readonly hp: number
  readonly mode: MonsterMode
  /** 暫態巡邏時鐘。0 表示遠處休眠，走到附近再錯開起步。 */
  readonly patrolAt: number
  readonly patrolStep: number
  /** 上一段巡邏離開的格子（純暫態、不存檔），用來避免機械性原地來回折返。 */
  readonly patrolFrom?: Tile
  /** 沒有空位時等一小段再試；閒置時表示剛回家仍需讓位，完成後清除。 */
  readonly retryAt?: number
  readonly nextAttackAt: number
  /** 生成後尚未嘗試開場技。放棄追擊不重置。 */
  readonly openingReady?: boolean
  /** 各法術（依 kindData.spells 的順序）冷卻結束的時間；沒給的就是可以放。 */
  readonly spellReadyAt: readonly number[]
  /** 正在前搖的法術；沒有為 null。前搖期間怪物原地不動，被控制、被沉默（法術）或放棄追擊就取消。 */
  readonly casting: Casting | null
  /** 追擊中攻擊的對象：同伴編號，null 是玩家（見 monster-target.ts）；放棄追擊或解除鎖定就回到 null。 */
  readonly target: number | null
  /** 最近一次打到它的同伴編號；怪物下一次行動時依「同伴是否比玩家更近」決定要不要轉向，用過就清掉。 */
  readonly hitBy: number | null
  /** 身上的狀態；不存檔，重生就乾淨。 */
  readonly status: StatusState
}

/** 前搖中的法術：畫面據此在 tiles 上標預警；remainingMs 是還要多久結算。 */
export interface CastingSnapshot {
  readonly name: string
  readonly castMs: number
  readonly remainingMs: number
  readonly tiles: readonly Tile[]
}

export interface MonsterSnapshot extends Point {
  readonly id: number
  readonly kind: string
  readonly name: string
  readonly behaviour: MonsterKind['behaviour']
  /** 首領（見 GLOSSARY「首領」）：畫面據此放大、標示。 */
  readonly boss: boolean
  /** 溫馴生物：不主動攻擊，只有明確點選才會成為目標（畫面據此標示，bot 據此排除）。 */
  readonly tame: boolean
  readonly hp: number
  readonly maxHp: number
  readonly mode: MonsterMode
  readonly statuses: readonly StatusSnapshot[]
  /** 正在前搖的法術；沒有為 null。 */
  readonly casting: CastingSnapshot | null
}

/** 追擊範圍（格）：首領看 boss 欄位，一般怪看自己的欄位。 */
export function leashRangeOf(kind: MonsterKind): number {
  return kind.boss ? kind.boss.leashRange : kind.leashRange
}

/** 免疫的狀態：首領看 boss 欄位，一般怪看自己的欄位。 */
export function statusImmuneOf(kind: MonsterKind): readonly HarmfulStatus[] {
  return kind.boss ? kind.boss.statusImmune : (kind.statusImmune ?? [])
}

/** 看穿隱身：首領看 boss 欄位，一般怪看自己的欄位。 */
export function seesThroughStealthOf(kind: MonsterKind): boolean {
  return kind.boss ? kind.boss.seesThroughStealth : kind.seesThroughStealth === true
}

/** 生成第 index 個一般生成點的怪物；重生時 at 是生成點附近的空格，預設就在生成點上。 */
export function spawnMonster(map: GameMap, kinds: MonsterKinds, index: number, at?: Tile): MonsterState {
  const spawn = map.monsterSpawns[index]
  if (!spawn) throw new Error(`沒有第 ${index} 個生成點`)
  return buildMonster(kinds, index + 1, spawn.kind, spawn.at, null, at)
}

/** 生成第 index 個首領生成點的首領；id 接在一般生成點之後。 */
export function spawnBoss(map: GameMap, kinds: MonsterKinds, index: number, at?: Tile): MonsterState {
  const spawn = map.bossSpawns[index]
  if (!spawn) throw new Error(`沒有第 ${index} 個首領生成點`)
  return buildMonster(kinds, map.monsterSpawns.length + index + 1, spawn.kind, spawn.at, spawn.id, at)
}

function buildMonster(kinds: MonsterKinds, id: number, kind: string, home: Tile, bossSpawnId: string | null, at?: Tile): MonsterState {
  const kindData = kinds[kind]
  if (!kindData) throw new Error(`未知的怪物種類：${kind}`)
  const start = at ?? home
  return {
    id,
    bossSpawnId,
    kind,
    kindData,
    home: { x: home.x, y: home.y },
    hp: kindData.maxHp,
    position: { x: start.x, y: start.y },
    route: [],
    chaseGoal: null,
    mode: 'idle',
    patrolAt: 0,
    patrolStep: 0,
    nextAttackAt: 0,
    openingReady: kindData.spells?.some(spell => spell.opening),
    spellReadyAt: [],
    casting: null,
    target: null,
    hitBy: null,
    status: noStatus,
  }
}

/** 進場時的一般怪（每個生成點一隻）；首領不在這裡，見 bosses.ts。 */
export function spawnMonsters(map: GameMap, kinds: MonsterKinds): MonsterState[] {
  return map.monsterSpawns.map((_, index) => spawnMonster(map, kinds, index))
}

/** 移動中的怪物占住整段，即使被激怒、放棄追擊而清掉了路徑。 */
export function occupiedByMonster({ position, route }: MonsterState): Tile[] {
  if (Number.isInteger(position.x) && Number.isInteger(position.y)) return [position]
  const to = route[0] ?? tileOf(position)
  const from = { x: to.x + Math.sign(position.x - to.x), y: to.y + Math.sign(position.y - to.y) }
  return [from, to]
}

interface FreeTileOptions {
  /** 搜尋半徑（格）；預設是怪物重生的半徑。 */
  readonly radius?: number
  /** 安全區內的格子也算空格（同伴可以站在安全區）；預設不算。 */
  readonly safeZone?: boolean
}

/** home 周圍的空格（含 home 本身），由近到遠、一樣近依 y、x 排序：可通行、沒有 NPC、不在 occupied 裡，預設也不在安全區。 */
export function freeTilesNear(map: GameMap, home: Tile, occupied: readonly Tile[], { radius = monsterRules.respawnSearchRadius, safeZone = false }: FreeTileOptions = {}): Tile[] {
  const candidates: Tile[] = []
  for (let y = home.y - radius; y <= home.y + radius; y++) {
    for (let x = home.x - radius; x <= home.x + radius; x++) {
      const tile = { x, y }
      const blocked = !isWalkable(map, tile) || (!safeZone && inSafeZone(map, tile)) || map.npcs.some(npc => npc.at.x === x && npc.at.y === y)
      if (!blocked && !occupied.some(other => other.x === x && other.y === y)) candidates.push(tile)
    }
  }
  const away = (tile: Tile) => (tile.x - home.x) ** 2 + (tile.y - home.y) ** 2
  return candidates.sort((a, b) => away(a) - away(b) || a.y - b.y || a.x - b.x)
}

/** 生成時只取能走回家的空格，避免被擠到牆壁或安全區的另一側。 */
export function freeTileNear(map: GameMap, home: Tile, occupied: readonly Tile[], pathfinder: Pathfinder): Tile | null {
  return freeTilesNear(map, home, occupied).find(tile => pathfinder.reaches(tile, home)) ?? null
}

/** 被攻擊：idle 的怪鎖定玩家，並從此刻起算自己的出手間隔；已在追擊或正在回家的不變。 */
export function provoke(monster: MonsterState, timeMs: number): MonsterState {
  if (monster.mode !== 'idle') return monster
  // 巡邏中途被拉走只丟棄舊路徑，保留實際位置讓追擊沿原格回到格心。
  return { ...monster, mode: 'aggro', route: [], chaseGoal: null, retryAt: undefined, patrolAt: 0, patrolFrom: undefined, nextAttackAt: timeMs + monster.kindData.attackIntervalMs }
}

/** 解除鎖定，停在原地。 */
export function calm(monster: MonsterState): MonsterState {
  return { ...monster, mode: 'idle', route: [], chaseGoal: null, retryAt: undefined, patrolFrom: undefined, target: null, hitBy: null }
}

/** 放棄追擊：走回生成點，路上不理會玩家。 */
export function giveUp(monster: MonsterState): MonsterState {
  return { ...monster, mode: 'returning', retryAt: undefined, openingReady: false, route: [], chaseGoal: null, patrolFrom: undefined, target: null, hitBy: null }
}

export function damaged(monster: MonsterState, amount: number): MonsterState {
  return { ...monster, hp: monster.hp - amount }
}

/** 移動與攻擊的速度比例（1 是原速）：減速是速度通道上的負值，拉長移動與攻擊間隔。 */
export function speedFactor(monster: MonsterState): number {
  return speedMultiplier(-slowPercent(monster.status))
}

/** 出手後排下一次出手的時間；減速時間隔變長。 */
export function attacked(monster: MonsterState, timeMs: number): MonsterState {
  return { ...monster, nextAttackAt: timeMs + scaledInterval(monster.kindData.attackIntervalMs, -slowPercent(monster.status)) }
}

function castingSnapshot(monster: MonsterState, now: number): CastingSnapshot | null {
  const { casting } = monster
  const skill = casting && monster.kindData.spells?.[casting.spellIndex]?.skill
  if (!casting || !skill) return null
  return Object.freeze({
    name: skill.name,
    castMs: skill.castMs ?? 0,
    remainingMs: casting.endsAt - now,
    tiles: Object.freeze(casting.tiles.map(tile => Object.freeze({ x: tile.x, y: tile.y }))),
  })
}

export function monsterSnapshot(monster: MonsterState, now: number): MonsterSnapshot {
  return Object.freeze({
    id: monster.id,
    kind: monster.kind,
    name: monster.kindData.name,
    behaviour: monster.kindData.behaviour,
    boss: monster.bossSpawnId !== null,
    tame: monster.kindData.tame === true,
    hp: monster.hp,
    maxHp: monster.kindData.maxHp,
    x: monster.position.x,
    y: monster.position.y,
    mode: monster.mode,
    statuses: statusSnapshots(monster.status, now),
    casting: castingSnapshot(monster, now),
  })
}
