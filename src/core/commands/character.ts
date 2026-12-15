import { characterRules } from '../../data/character'
import { allocatePoints, checkAllocation, checkCreation, checkReset, newCharacter, resetAttributes } from '../character'
import { consumeItem } from '../consumables'
import { restoreHotbar } from '../hotbar'
import { classOf, emit, type Session } from '../session'
import { starterSkillIds } from '../learning'
import { giveStarterKit } from '../starter-kit'
import type { CommandOf, CommandResult } from './types'

type CharacterCommand = CommandOf<'create-character' | 'allocate-points' | 'reset-attributes'>

/** 建角（含起始配備、起手技能與快捷欄）、分配屬性點與重置屬性。 */
export function runCharacterCommand(s: Session, command: CharacterCommand): CommandResult {
  switch (command.type) {
    case 'create-character': {
      if (s.character) return { ok: false, reason: 'character-exists' }
      const { startingClassId } = characterRules
      const classDef = s.classes[startingClassId]
      if (!classDef) throw new Error(`職業資料沒有：${startingClassId}`)
      const reason = checkCreation(command.name, command.points, classDef)
      if (reason) return { ok: false, reason }
      s.character = newCharacter(command.name, command.points, startingClassId, classDef)
      s.inventory = giveStarterKit(s.inventory, s.items, classDef.starterKit)
      s.learned = starterSkillIds(classDef)
      s.hotbar = restoreHotbar(classDef.starterKit.hotbar, s.skills, s.items, s.learned)
      return { ok: true }
    }
    case 'allocate-points': {
      if (!s.character) return { ok: false, reason: 'no-character' }
      const reason = checkAllocation(command.points, s.character.unspentPoints, s.character.attributes)
      if (reason) return { ok: false, reason }
      s.character = allocatePoints(s.character, command.points)
      return { ok: true }
    }
    case 'reset-attributes': {
      const { character } = s
      if (!character) return { ok: false, reason: 'no-character' }
      const scroll = s.inventory.pack.find(({ itemId }) => s.items[itemId]?.use?.kind === 'reset-attributes')
      if (!scroll) return { ok: false, reason: 'item-not-found' }
      const classDef = classOf(s, character)
      const reason = checkReset(command.creation, command.extra, character, classDef)
      if (reason) return { ok: false, reason }
      const used = consumeItem(s.inventory, s.items, scroll.itemId)
      if (!used.ok) return used
      s.inventory = used.inventory
      s.character = resetAttributes(character, classDef, command.creation, command.extra)
      emit(s, { type: 'save-due' })
      return { ok: true }
    }
  }
}
