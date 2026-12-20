import { inSafeZone, isWalkable, type Tile } from './map'
import { speedFactor, type MonsterState } from './monsters'
import { walk, type Mover } from './movement'
import { connectionsFrom, regionAt, spaceOf, toWorld } from './overland'
import type { Session } from './session'
import { isControlled } from './status'
import { distancePerStep } from './timing'
import type { World } from './world'
import { key } from './world-paths'
import { zoneAt } from './zones'

const radius = 20
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const

/** 依生成點和步序分散方向與停頓，不改變命中、掉寶等抽選的順序。 */
function rhythm({ home, id, patrolStep }: MonsterState) {
  const seed = (home.y * 257 + home.x) * 65537 + id + patrolStep * 1999
  const mixed = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1)
  return (mixed ^ (mixed >>> 16)) >>> 0
}

/** 室外相連後門與落腳點仍要保留，含兩條新增的道路。 */
export function patrolExclusions(world: World) {
  const spaces = new Map<string, Map<string, 'closed' | 'spawn'>>()
  function exclude(id: string, tile: Tile, kind: 'closed' | 'spawn' = 'closed') {
    const space = spaceOf(world, id)
    if (!spaces.has(space)) spaces.set(space, new Map())
    const tiles = spaces.get(space)!
    const at = key(toWorld(world, id, tile))
    if (tiles.get(at) !== 'closed') tiles.set(at, kind)
  }
  for (const [id, map] of Object.entries(world.maps)) {
    for (const spawn of [...map.monsterSpawns, ...map.bossSpawns]) exclude(id, spawn.at, 'spawn')
    exclude(id, map.spawn)
    for (const npc of map.npcs) exclude(id, npc.at)
    for (const link of connectionsFrom(world, id)) {
      exclude(id, link.at)
      exclude(link.to, link.arrival)
    }
  }
  return spaces
}

/** 巡邏只走相鄰的正交格；途中保留兩端，前方被玩家佔用還能原路折返。 */
function origin(m: MonsterState, to: Tile): Tile {
  return { x: to.x + Math.sign(m.position.x - to.x), y: to.y + Math.sign(m.position.y - to.y) }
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
  for (const m of s.monsters) {
    // 包含邊緣怪的下一格與可能走進該格的角色。
    if (Math.abs(m.position.y - s.player.position.y) > radius + 3) continue
    if (m.mode !== 'idle') block(m)
    else if (m.route[0]) {
      reserve(origin(m, m.route[0]), m.id)
      reserve(m.route[0], m.id)
    } else reserve(m.position, m.id)
  }
  return {
    reserve,
    blocked(p: Tile, id: number) {
      const owner = occupied.get(index(p))
      return owner !== undefined && owner !== id
    },
  }
}

type Reservations = ReturnType<typeof reservations>

function destination(s: Session, monster: MonsterState, tiles: Reservations): Tile | undefined {
  const { home, position } = monster
  const region = regionAt(s.world, s.mapId, home)
  const zone = zoneAt(s.world, region, home)
  const excluded = s.patrolExclusions?.get(spaceOf(s.world, region))
  const start = rhythm(monster) % directions.length
  for (let i = 0; i < directions.length; i++) {
    const [dx, dy] = directions[(start + i) % directions.length]!
    const tile = { x: position.x + dx, y: position.y + dy }
    if (Math.hypot(tile.x - home.x, tile.y - home.y) > 2) continue
    if (!isWalkable(s.map, tile) || inSafeZone(s.map, tile)) continue
    if (tiles.blocked(tile, monster.id)) continue
    const entry = excluded?.get(key(tile))
    if (entry === 'closed' || (entry === 'spawn' && (tile.x !== home.x || tile.y !== home.y))) continue
    if (regionAt(s.world, s.mapId, tile) === region && zoneAt(s.world, region, tile) === zone) return tile
  }
}

function patrolStep(s: Session, m: MonsterState, tiles: Reservations): MonsterState {
  if (m.mode !== 'idle' || m.kindData.idlePatrol === false) return m
  const boss = m.bossSpawnId !== null
  let next: Tile | undefined = m.route[0]
  if (!next) {
    if (Math.abs(m.position.y - s.player.position.y) > radius || Math.abs(m.position.x - s.player.position.x) > radius) {
      return m.patrolAt ? { ...m, patrolAt: 0 } : m
    }
    if (!m.patrolAt) return { ...m, patrolAt: s.timeMs + (boss ? 1500 : 1000 + rhythm(m) % 2800) }
    if (s.timeMs < m.patrolAt || m.id === s.target) return m
  }
  if (m.casting || isControlled(m.status) || s.timeMs <= (s.hitReactions?.monsters.get(m.id)?.until ?? -1)) return m
  if (!next) {
    next = destination(s, m, tiles)
    if (next) tiles.reserve(next, m.id)
  } else if (tiles.blocked(next, m.id)) {
    next = origin(m, next)
    if (tiles.blocked(next, m.id)) return m
  }
  const speed = boss ? 1 : Math.min(2, Math.max(1.2, m.kindData.moveSpeed * 0.48))
  const moved = next ? walk({ position: m.position, route: [next], chaseGoal: null }, distancePerStep(speed * speedFactor(m))) : m
  if (moved.route.length) return { ...m, ...moved }
  return { ...m, ...moved, patrolStep: m.patrolStep + 1, patrolAt: s.timeMs + (boss ? 1500 : 600) + rhythm(m) % 1100 }
}

export function patrol(s: Session) {
  const tiles = reservations(s)
  s.monsters = s.monsters.map(m => patrolStep(s, m, tiles))
}
