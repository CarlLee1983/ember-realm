import { characterRules } from '../../data/character'
import { allocatePoints, checkAllocation, checkCreation, newCharacter } from '../character'
import { restoreHotbar } from '../hotbar'
import type { Session } from '../session'
import { giveStarterKit } from '../starter-kit'
import type { CommandOf, CommandResult } from './types'

type CharacterCommand = CommandOf<'create-character' | 'allocate-points'>

/** 建角（含起始配備與快捷欄）與分配屬性點。 */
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
      if (s.starterKit) {
        s.inventory = giveStarterKit(s.inventory, s.items, s.starterKit)
        s.hotbar = restoreHotbar(s.starterKit.hotbar, s.skills, s.items)
      }
      return { ok: true }
    }
    case 'allocate-points': {
      if (!s.character) return { ok: false, reason: 'no-character' }
      const reason = checkAllocation(command.points, s.character.unspentPoints, s.character.attributes)
      if (reason) return { ok: false, reason }
      s.character = allocatePoints(s.character, command.points)
      return { ok: true }
    }
  }
}
