import type { CharacterState } from './character'
import { canCarry } from './encumbrance'
import { addLoot, lootWeight, totalWeight } from './inventory'
import { placeOnGround, rollLoot, type GroundItem } from './loot'
import { tileOf, type Tile } from './map'
import type { MonsterState } from './monsters'
import { announceCollected, collectProgress, openQuestItems } from './quests'
import { emit, playerStats, type Session } from './session'

export function placeLoot(s: Session, loot: GroundItem['loot'], at: Tile, lifetimeMs?: number): GroundItem {
  const item = placeOnGround(s.nextGroundId, s.mapId, loot, at, s.timeMs, lifetimeMs)
  s.nextGroundId += 1
  s.ground = [...s.ground, item]
  return item
}

export function dropLoot(s: Session, monster: MonsterState) {
  if (!monster.kindData.loot) return
  const at = tileOf(monster.position)
  for (const loot of rollLoot(monster.kindData.loot, s.items, s.random, s.rates, openQuestItems(s))) {
    const item = placeLoot(s, loot, at)
    emit(s, { type: 'loot-dropped', groundItemId: item.id, loot, x: at.x, y: at.y })
  }
}

export function pickUp(s: Session, item: GroundItem, state: CharacterState) {
  s.pickupTarget = null
  if (item.loot.kind === 'item' && !canCarry(totalWeight(s.inventory, s.items), lootWeight(s.items, item.loot), playerStats(s, state).carryCapacity)) {
    emit(s, { type: 'pickup-refused', groundItemId: item.id, loot: item.loot, reason: 'overweight' })
    return
  }
  s.ground = s.ground.filter(other => other.id !== item.id)
  const collected = collectProgress(s)
  s.inventory = addLoot(s.inventory, s.items, item.loot)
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
