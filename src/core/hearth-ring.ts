import { monsterRules } from '../data/monsters'
import { monstersOnEntry } from './bosses'
import type { CommandOf, CommandResult } from './commands/types'
import { isWalkable, portalAt, tileOf, type Tile } from './map'
import { physicalMap, regionAt, sameSpace, toLocal, toWorld } from './overland'
import { homeOf } from './places'
import { emit, type Session } from './session'
import { travelTo } from './travel'
import type { World } from './world'
import { zoneAt } from './zones'

export type HearthMark = Tile & { readonly mapId: string }

function legal(world: World, id: string, tile: Tile) {
  const map = physicalMap(world, id)
  return isWalkable(map, tile) && regionAt(world, id, tile) === id && !portalAt(map, tile)
    && !map.npcs.some(({ at }) => at.x === tile.x && at.y === tile.y)
}

/** 僅記當地座標。戶外延伸道路也依物理地形和區域判定，不以原圖高度截斷。 */
export function validHearthMark(world: World, value: unknown): value is HearthMark {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const keys = Object.keys(value)
  if (keys.length !== 3 || !keys.includes('mapId') || !keys.includes('x') || !keys.includes('y')) return false
  const { mapId, x, y } = value as Record<string, unknown>
  return typeof mapId === 'string' && Object.hasOwn(world.maps, mapId) && !world.maps[mapId].settlement
    && typeof x === 'number' && Number.isSafeInteger(x) && typeof y === 'number' && Number.isSafeInteger(y)
    && legal(world, mapId, toWorld(world, mapId, { x, y }))
}

// 依步數搜尋同區落點。跨場景先用暫存狀態計算進場怪物，避免拒絕時改動首領計時。
function landing(s: Session, id: string, at: Tile): Tile | undefined {
  const { world } = s
  const map = physicalMap(world, id)
  const monsters = sameSpace(world, s.mapId, id) ? s.monsters : monstersOnEntry({ ...s, mapId: id, map })
  const occupied = monsters.map(m => tileOf(m.position))
  const zone = zoneAt(world, id, at)
  const queue = [{ at, steps: 0 }]
  const seen = new Set<number>()
  for (const { at: tile, steps } of queue) {
    const { x, y } = tile
    const key = y * map.width + x
    if (seen.has(key) || !legal(world, id, tile) || zoneAt(world, id, tile) !== zone) continue
    seen.add(key)
    if (!occupied.some(p => p.x === x && p.y === y)) return tile
    if (steps >= monsterRules.respawnSearchRadius) continue
    for (const next of [{ x, y: y - 1 }, { x: x - 1, y }, { x: x + 1, y }, { x, y: y + 1 }]) {
      queue.push({ at: next, steps: steps + 1 })
    }
  }
}

export function useHearthRing(s: Session, action: CommandOf<'hearth-ring'>['action']): CommandResult {
  if (!s.character || s.character.hp <= 0) return { ok: false, reason: 'no-character' }
  if (!s.inventory.equipment.ring?.some(cell => cell?.itemId === 'hearth-ring')) return { ok: false, reason: 'ring-required' }
  const blocked = { ok: false, reason: 'ring-blocked' } as const
  const { world, mapId, hearthMark } = s
  if (action === 'home') {
    const mark = { mapId, ...toLocal(world, mapId, tileOf(s.player.position)) }
    if (!validHearthMark(world, mark)) return blocked
    const home = homeOf(s)
    const at = landing(s, home.mapId, physicalMap(world, home.mapId).spawn)
    if (!at) return blocked
    travelTo(s, home.mapId, at)
    s.hearthMark = mark
    emit(s, { type: 'returned-to-settlement', source: 'hearth-ring', at: { ...at } })
  } else {
    if (action !== 'return' || !s.map.settlement) return blocked
    if (!hearthMark) return { ok: false, reason: 'ring-no-mark' }
    if (!validHearthMark(world, hearthMark)) return blocked
    const { mapId: id, x, y } = hearthMark
    const at = landing(s, id, toWorld(world, id, { x, y }))
    if (!at) return blocked
    travelTo(s, id, at)
    delete s.hearthMark
    const destination = toLocal(world, id, at)
    emit(s, { type: 'returned-to-hunt', at: { ...at }, mapId: id, name: world.maps[id].name ?? id, x: destination.x, y: destination.y })
  }
  emit(s, { type: 'save-due' })
  return { ok: true }
}
