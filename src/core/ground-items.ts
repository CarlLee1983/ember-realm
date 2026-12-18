import { shopRules } from '../data/shop'
import type { CharacterState } from './character'
import type { Items } from './items'
import { addLoot, roundWeight, lootWeight, totalWeight, type InventoryState } from './inventory'
import { placeOnGround, rollLoot, type GroundItem } from './loot'
import { tileOf, type Tile } from './map'
import { regionAt } from './overland'
import type { MonsterState } from './monsters'
import { announceCollected, collectProgress, openQuestItems } from './quests'
import { emit, playerStats, type Session } from './session'

export function placeLoot(s: Session, loot: GroundItem['loot'], at: Tile, lifetimeMs?: number): GroundItem {
  const mapId = regionAt(s.world, s.mapId, at)
  const item = placeOnGround(s.nextGroundId, mapId, loot, at, s.timeMs, lifetimeMs)
  s.nextGroundId += 1
  s.ground = [...s.ground, item]
  return item
}

function tryReceive(inventory: InventoryState, items: Items, loot: GroundItem['loot'], capacity: number) {
  if (loot.kind === 'gold' && inventory.gold + loot.amount > shopRules.goldCap) return 'gold-cap'
  if (loot.kind === 'item' && roundWeight(totalWeight(inventory, items) + lootWeight(items, loot)) > capacity) return 'overweight'
  return addLoot(inventory, items, loot)
}

export function dropLoot(s: Session, monster: MonsterState, state: CharacterState) {
  if (!monster.kindData.loot) return
  const at = tileOf(monster.position)
  for (const loot of rollLoot(monster.kindData.loot, s.items, s.random, s.rates, openQuestItems(s))) {
    const result = s.autoCollectLoot ? tryReceive(s.inventory, s.items, loot, playerStats(s, state).carryCapacity) : null
    if (result && typeof result !== 'string') {
      const collected = collectProgress(s)
      s.inventory = result
      emit(s, { type: 'loot-bagged', loot, x: at.x, y: at.y })
      announceCollected(s, collected)
      continue
    }
    const item = placeLoot(s, loot, at)
    emit(s, { type: 'loot-dropped', groundItemId: item.id, loot, x: at.x, y: at.y, ...(result && { reason: result }) })
  }
}

export function pickUp(s: Session, item: GroundItem, state: CharacterState) {
  s.pickupTarget = null
  const result = tryReceive(s.inventory, s.items, item.loot, playerStats(s, state).carryCapacity)
  if (typeof result === 'string') {
    emit(s, { type: 'pickup-refused', groundItemId: item.id, loot: item.loot, reason: result })
    return
  }
  s.ground = s.ground.filter(other => other.id !== item.id)
  const collected = collectProgress(s)
  s.inventory = result
  emit(s, { type: 'picked-up', groundItemId: item.id, loot: item.loot })
  announceCollected(s, collected)
}

export function expireGround(s: Session) {
  const gone = s.ground.filter(item => s.timeMs >= item.expiresAt)
  if (gone.length === 0) return
  s.ground = s.ground.filter(item => s.timeMs < item.expiresAt)
  for (const item of gone) emit(s, { type: 'item-expired', groundItemId: item.id, loot: item.loot })
  if (!s.ground.some(item => item.id === s.pickupTarget)) s.pickupTarget = null
}
