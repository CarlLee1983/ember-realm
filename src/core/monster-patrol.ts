import { patrolProfileOf, type PatrolProfile } from '../data/patrol-profiles'
import { inSafeZone, isWalkable, tileOf, type Tile } from './map'
import { occupiedByMonster, speedFactor, type MonsterState } from './monsters'
import { walk, type Mover } from './movement'
import { connectionsFrom, regionAt, spaceOf, toWorld } from './overland'
import { chebyshev } from './sight'
import type { Session } from './session'
import { isControlled } from './status'
import { distancePerStep } from './timing'
import type { World } from './world'
import { key } from './world-paths'
import { zoneAt } from './zones'

const activationRadius = 20
const cardinal = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const
const allDirections = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const

interface SpaceExclusions {
  readonly tiles: Map<string, 'closed' | 'spawn'>
  readonly arrivals: Tile[]
}

/** 依生成點和步序分散方向、步數與停頓，不改變命中、掉寶等抽選的順序。 */
function rhythm({ home, id, patrolStep }: MonsterState, salt = 0) {
  const seed = (home.y * 257 + home.x) * 65537 + id + patrolStep * 1999 + salt * 7919
  const mixed = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1)
  return (mixed ^ (mixed >>> 16)) >>> 0
}

/** 室外相連後門與落腳點仍要保留，含兩條新增的道路，同時蒐集傳送落腳格供主動怪避開。 */
export function patrolExclusions(world: World) {
  const spaces = new Map<string, SpaceExclusions>()
  function spaceEntry(id: string) {
    const space = spaceOf(world, id)
    let entry = spaces.get(space)
    if (!entry) {
      entry = { tiles: new Map(), arrivals: [] }
      spaces.set(space, entry)
    }
    return entry
  }
  function exclude(id: string, tile: Tile, kind: 'closed' | 'spawn' = 'closed') {
    const { tiles } = spaceEntry(id)
    const at = key(toWorld(world, id, tile))
    if (tiles.get(at) !== 'closed') tiles.set(at, kind)
  }
  function markArrival(id: string, tile: Tile) {
    const { arrivals } = spaceEntry(id)
    const worldTile = toWorld(world, id, tile)
    if (!arrivals.some(a => a.x === worldTile.x && a.y === worldTile.y)) arrivals.push(worldTile)
  }
  for (const [id, map] of Object.entries(world.maps)) {
    for (const spawn of [...map.monsterSpawns, ...map.bossSpawns]) exclude(id, spawn.at, 'spawn')
    exclude(id, map.spawn)
    for (const npc of map.npcs) exclude(id, npc.at)
    for (const link of connectionsFrom(world, id)) {
      exclude(id, link.at)
      exclude(link.to, link.arrival)
      if (!link.walk) markArrival(link.to, link.arrival)
    }
  }
  return spaces
}

function reservations(s: Session) {
  const occupied = new Map<number, number>()
  const index = (p: Tile) => Math.round(p.y) * s.map.width + Math.round(p.x)
  function reserve(p: Tile, id: number) {
    const i = index(p)
    const owner = occupied.get(i)
    occupied.set(i, owner === undefined || owner === id ? id : 0)
  }
  function block(actor: Mover) {
    reserve(actor.position, 0)
    if (actor.route[0]) reserve(actor.route[0], 0)
  }
  block(s.player)
  for (const ally of s.companions) if (ally.placed) block(ally)
  const peers: { id: number; x: number; y: number }[] = []
  for (const m of s.monsters) {
    // 包含邊緣怪的下一格與可能走進該格的角色。
    if (Math.abs(m.position.y - s.player.position.y) > activationRadius + 4) continue
    peers.push({ id: m.id, x: m.position.x, y: m.position.y })
    for (const tile of occupiedByMonster(m)) reserve(tile, m.id)
  }
  return {
    reserve,
    peers,
    blocked(p: Tile, id: number) {
      const owner = occupied.get(index(p))
      return owner !== undefined && owner !== id
    },
  }
}

type Reservations = ReturnType<typeof reservations>

function effectiveRadius(s: Session, monster: MonsterState, profile: PatrolProfile, region: string): number {
  const configured = monster.bossSpawnId === null ? s.map.monsterSpawns[monster.id - 1]?.patrolRadius : undefined
  if (configured !== undefined) return configured
  const base = 2
  if (monster.bossSpawnId !== null || spaceOf(s.world, region) !== 'overland' || !profile.overlandBonusRadius) {
    return base
  }
  const cap = monster.kindData.behaviour === 'aggressive' ? 3 : 4
  return Math.min(cap, base + profile.overlandBonusRadius)
}

function insideArrivalSight(monster: MonsterState, candidate: Tile, arrivals: readonly Tile[] | undefined): boolean {
  if (monster.kindData.behaviour !== 'aggressive' || !arrivals?.length) return false
  const sight = monster.kindData.sightRange
  for (const arrival of arrivals) {
    // 只有原本在視野外的落腳格才強制守護安全線。
    if (chebyshev(monster.home, arrival) <= sight) continue
    if (chebyshev(candidate, arrival) <= sight) return true
  }
  return false
}

function canEnterTile(
  s: Session,
  monster: MonsterState,
  from: Tile,
  tile: Tile,
  patrolRadius: number,
  region: string,
  zone: ReturnType<typeof zoneAt>,
  excluded: SpaceExclusions | undefined,
  tiles: Reservations,
): boolean {
  const { home } = monster
  const dx = tile.x - from.x
  const dy = tile.y - from.y
  // 斜角移動不切牆角。
  if (dx !== 0 && dy !== 0) {
    if (!isWalkable(s.map, { x: from.x + dx, y: from.y }) || !isWalkable(s.map, { x: from.x, y: from.y + dy })) {
      return false
    }
  }
  if (Math.hypot(tile.x - home.x, tile.y - home.y) > patrolRadius) return false
  if (!isWalkable(s.map, tile) || inSafeZone(s.map, tile)) return false
  if (tiles.blocked(tile, monster.id)) return false
  const entry = excluded?.tiles.get(key(tile))
  if (entry === 'closed' || (entry === 'spawn' && (tile.x !== home.x || tile.y !== home.y))) return false
  if (insideArrivalSight(monster, tile, excluded?.arrivals)) return false
  return regionAt(s.world, s.mapId, tile) === region && zoneAt(s.world, region, tile) === zone
}

function pickNextTile(
  s: Session,
  monster: MonsterState,
  profile: PatrolProfile,
  from: Tile,
  prev: Tile | undefined,
  heading: Tile | undefined,
  stepIndex: number,
  patrolRadius: number,
  region: string,
  zone: ReturnType<typeof zoneAt>,
  excluded: SpaceExclusions | undefined,
  tiles: Reservations,
): Tile | undefined {
  const { home } = monster
  const dirs = profile.diagonal ? allDirections : cardinal
  const noise = rhythm(monster, stepIndex + 1)
  const useHeuristic = profile.maxSteps > 1
  if (!useHeuristic) {
    // 單步基準（首領與合成測試）維持簡潔確定性輪巡，確保既有斷言完全相容。
    const start = rhythm(monster, stepIndex) % dirs.length
    for (let i = 0; i < dirs.length; i++) {
      const [dx, dy] = dirs[(start + i) % dirs.length]!
      const tile = { x: from.x + dx, y: from.y + dy }
      if (canEnterTile(s, monster, from, tile, patrolRadius, region, zone, excluded, tiles)) return tile
    }
    return undefined
  }

  let best: Tile | undefined
  let bestScore = -Infinity
  const fromHomeDist = Math.hypot(from.x - home.x, from.y - home.y)
  for (let i = 0; i < dirs.length; i++) {
    const [dx, dy] = dirs[i]!
    const tile = { x: from.x + dx, y: from.y + dy }
    if (!canEnterTile(s, monster, from, tile, patrolRadius, region, zone, excluded, tiles)) continue

    let score = (rhythm(monster, stepIndex * 13 + i + 3) % 15)
    // 防折返：除非沒有其他選擇，避免在兩格之間來回抽動。
    if (prev && tile.x === prev.x && tile.y === prev.y) score -= 26
    // 動量連貫：偏好沿著前一步或 ±45° 弧線前進。
    if (heading) {
      const dot = (dx * heading.x + dy * heading.y) / (Math.hypot(dx, dy) * Math.hypot(heading.x, heading.y))
      if (dot > 0.65) score += 12
      else if (dot >= 0) score += 4
    }
    // 領地回拉：靠近邊界時略偏好向內或切線方向，減少貼邊卡頓。
    const nextHomeDist = Math.hypot(tile.x - home.x, tile.y - home.y)
    if (fromHomeDist > patrolRadius * 0.75 && nextHomeDist <= fromHomeDist) score += 6
    // 防扎堆：避開鄰近其他怪物，讓群落自然展開。
    for (const peer of tiles.peers) {
      if (peer.id === monster.id) continue
      const d = Math.hypot(peer.x - tile.x, peer.y - tile.y)
      if (d <= 1.5) score -= 40
      else if (d <= 2.5) score -= 12
    }
    // 輕微打破平手以保確定性。
    score += ((noise >>> (i % 16)) & 3) * 0.1
    if (score > bestScore) {
      bestScore = score
      best = tile
    }
  }
  return best
}

function planPatrolRoute(s: Session, monster: MonsterState, profile: PatrolProfile, tiles: Reservations): Tile[] {
  const region = regionAt(s.world, s.mapId, monster.home)
  const zone = zoneAt(s.world, region, monster.home)
  const excluded = s.patrolExclusions?.get(spaceOf(s.world, region))
  const patrolRadius = effectiveRadius(s, monster, profile, region)
  const plannedSteps = profile.maxSteps === 1 ? 1 : 1 + (rhythm(monster, 17) % profile.maxSteps)

  const route: Tile[] = []
  let current = tileOf(monster.position)
  let prev = monster.patrolFrom
  let heading = prev ? { x: current.x - prev.x, y: current.y - prev.y } : undefined
  if (heading && heading.x === 0 && heading.y === 0) heading = undefined

  for (let step = 0; step < plannedSteps; step++) {
    const next = pickNextTile(s, monster, profile, current, prev, heading, step, patrolRadius, region, zone, excluded, tiles)
    if (!next) break
    // 避免同一段多步路徑踩回已經選過的中繼格。
    if (route.some(t => t.x === next.x && t.y === next.y)) break
    route.push(next)
    heading = { x: next.x - current.x, y: next.y - current.y }
    prev = current
    current = next
  }
  return route
}

function patrolStep(s: Session, m: MonsterState, tiles: Reservations): MonsterState {
  if (m.mode !== 'idle' || m.retryAt !== undefined || m.kindData.idlePatrol === false) return m
  const boss = m.bossSpawnId !== null
  const profile = patrolProfileOf(m.kind, boss)
  const far = Math.abs(m.position.y - s.player.position.y) > activationRadius
    || Math.abs(m.position.x - s.player.position.x) > activationRadius
  let route: readonly Tile[] = m.route

  if (!route.length) {
    if (far) return m.patrolAt ? { ...m, patrolAt: 0 } : m
    if (!m.patrolAt) {
      const delay = boss ? 1500 : 1000 + rhythm(m) % 2800
      return { ...m, patrolAt: s.timeMs + delay }
    }
    if (s.timeMs < m.patrolAt || m.id === s.target) return m
  }
  if (m.casting || isControlled(m.status) || s.timeMs <= (s.hitReactions?.monsters.get(m.id)?.until ?? -1)) return m

  // 被玩家鎖定或離開視野激活圈時，截斷多餘後續格，只走完眼前這一步即停。
  if (route.length > 1 && (m.id === s.target || far)) {
    route = [route[0]!]
  }

  let nextFrom = m.patrolFrom
  if (!route.length) {
    route = planPatrolRoute(s, m, profile, tiles)
    if (route[0]) tiles.reserve(route[0], m.id)
  } else if (tiles.blocked(route[0]!, m.id)) {
    // 正在跨向的下一格被臨時佔住時退回原起點格心，不強穿。
    const retreat = occupiedByMonster(m)[0]!
    if (tiles.blocked(retreat, m.id)) return m
    route = [retreat]
  }

  const speed = boss
    ? 1
    : Math.min(profile.maxSpeed, Math.max(profile.minSpeed, m.kindData.moveSpeed * profile.speedFactor))
  const region = regionAt(s.world, s.mapId, m.home)
  const zone = zoneAt(s.world, region, m.home)
  const excluded = s.patrolExclusions?.get(spaceOf(s.world, region))
  const patrolRadius = effectiveRadius(s, m, profile, region)

  const checkNext = (from: Tile, remaining: readonly Tile[]) => {
    const next = remaining[0]
    if (!next) return null
    if (!canEnterTile(s, m, from, next, patrolRadius, region, zone, excluded, tiles)) return null
    nextFrom = from
    tiles.reserve(next, m.id)
    return remaining
  }

  if (route[0] && Number.isInteger(m.position.x) && Number.isInteger(m.position.y)) {
    nextFrom = { x: m.position.x, y: m.position.y }
  }

  const moved = route.length
    ? walk({ position: m.position, route, chaseGoal: null }, distancePerStep(speed * speedFactor(m)), checkNext)
    : m
  if (moved.route.length) return { ...m, ...moved, patrolFrom: nextFrom }
  const pause = profile.pauseMinMs + (rhythm(m) % profile.pauseSpanMs)
  return { ...m, ...moved, patrolFrom: nextFrom, patrolStep: m.patrolStep + 1, patrolAt: s.timeMs + pause }
}

export function patrol(s: Session) {
  const tiles = reservations(s)
  s.monsters = s.monsters.map(m => patrolStep(s, m, tiles))
}
