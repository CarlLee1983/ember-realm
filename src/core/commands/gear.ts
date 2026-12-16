import { clampVitals } from '../character'
import { enhanceItem } from '../enhance'
import { equipItem, unequipItem } from '../equipment'
import { dropItem } from '../inventory'
import { tileOf } from '../map'
import { priceFactors } from '../reputation'
import { classOf, emit, playerStats, type Session } from '../session'
import { placeLoot } from '../ground-items'
import { runTownCommand, type TownCommand } from '../town-services'
import type { CommandOf, CommandResult } from './types'

type GearCommand = CommandOf<'equip' | 'unequip' | 'drop' | 'enhance'> | TownCommand

/** 裝備、強化、丟棄與城鎮買賣存取：改的是背包、身上裝備、倉庫與地上的道具。 */
export function runGearCommand(s: Session, command: GearCommand): CommandResult {
  if (!s.character) return { ok: false, reason: 'no-character' }
  switch (command.type) {
    case 'equip':
    case 'unequip': {
      const wearer = { classId: s.character.classId, classDef: classOf(s, s.character), level: s.character.level }
      const index = command.index ?? 0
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
    case 'buy':
    case 'sell':
    case 'deposit':
    case 'withdraw': {
      const change = runTownCommand(command, { inventory: s.inventory, storage: s.storage }, { map: s.map, items: s.items, position: s.player.position, capacity: playerStats(s, s.character).carryCapacity, highestLevel: s.character.highestLevel, prices: priceFactors(s.reputationRules, s.character.reputation) })
      if (!change.ok) return change
      s.inventory = change.state.inventory
      s.storage = change.state.storage
      for (const event of change.events) emit(s, event)
      return { ok: true }
    }
  }
}
