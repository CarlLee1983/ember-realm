import { recipeOf } from '../../data/smith'
import { clampVitals } from '../character'
import { enhanceItem } from '../enhance'
import { equipItem, unequipItem } from '../equipment'
import { dropItem, moveInPack, targetCell } from '../inventory'
import { tileOf } from '../map'
import { priceFactors } from '../reputation'
import { classOf, emit, playerStats, type Session } from '../session'
import { placeLoot } from '../ground-items'
import { runTownCommand, type TownCommand } from '../town-services'
import type { CommandOf, CommandResult } from './types'

type GearCommand = CommandOf<'equip' | 'unequip' | 'drop' | 'move-item' | 'enhance' | 'track-recipe'> | TownCommand

/** 裝備、強化、丟棄與城鎮買賣存取：改的是背包、身上裝備、倉庫與地上的道具。 */
export function runGearCommand(s: Session, command: GearCommand): CommandResult {
  if (!s.character || (s.character.hp <= 0 && (command.type === 'craft' || command.type === 'track-recipe'))) return { ok: false, reason: 'no-character' }
  switch (command.type) {
    case 'equip':
    case 'unequip': {
      const wearer = { classId: s.character.classId, classDef: classOf(s, s.character), level: s.character.level }
      const index = command.index ?? (command.type === 'equip' && Array.isArray(s.inventory.equipment[command.slot])
        ? targetCell(s.inventory, command.slot)
        : 0)
      const change = command.type === 'equip' ? equipItem(s.inventory, s.gear, wearer, command.itemId, command.slot, index, command.enhancement) : unequipItem(s.inventory, s.gear, command.slot, index)
      if (!change.ok) return change
      s.inventory = change.inventory
      s.character = clampVitals(s.character, playerStats(s, s.character))
      for (const event of change.events) emit(s, event)
      return { ok: true }
    }
    case 'enhance':
      return enhanceItem(s, command)
    case 'drop': {
      const dropped = dropItem(s.inventory, s.items, command.itemId, command.quantity ?? 1, command.enhancement)
      if (!dropped.ok) return dropped
      s.inventory = dropped.inventory
      const item = placeLoot(s, dropped.loot, tileOf(s.player.position))
      emit(s, { type: 'dropped', groundItemId: item.id, loot: dropped.loot })
      return { ok: true }
    }
    case 'move-item': {
      const pack = moveInPack(s.inventory.pack, command.item, command.to)
      if (!pack) return { ok: false, reason: 'item-not-found' }
      s.inventory = { ...s.inventory, pack }
      emit(s, { type: 'save-due' })
      return { ok: true }
    }
    case 'track-recipe':
      if (command.recipeId !== null && !recipeOf(command.recipeId)) return { ok: false, reason: 'unknown-recipe' }
      s.trackedRecipeId = command.recipeId ?? undefined
      emit(s, { type: 'save-due' })
      return { ok: true }
    case 'craft':
    case 'buy':
    case 'sell':
    case 'sell-batch':
    case 'deposit':
    case 'withdraw': {
      const change = runTownCommand(command, { inventory: s.inventory, storage: s.storage }, {
        map: s.map, items: s.items, position: s.player.position, trackedRecipeId: s.trackedRecipeId,
        capacity: playerStats(s, s.character).carryCapacity, highestLevel: s.character.highestLevel,
        prices: priceFactors(s.reputationRules, s.character.reputation),
      })
      if (!change.ok) return change
      s.inventory = change.state.inventory
      s.storage = change.state.storage
      if (command.type === 'craft' && command.recipeId === s.trackedRecipeId) s.trackedRecipeId = undefined
      for (const event of change.events) emit(s, event)
      return { ok: true }
    }
  }
}
