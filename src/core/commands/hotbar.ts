import { useItem, useSkill } from '../abilities'
import { activeForm, replacedSkillId } from '../form-gear'
import { hotbarEntryAt, setHotbarSlot } from '../hotbar'
import type { Session } from '../session'
import type { CommandOf, CommandResult } from './types'

type HotbarCommand = CommandOf<'set-hotbar' | 'use-hotbar' | 'use-item' | 'return-to-settlement'>

/** 快捷欄配置，以及技能與消耗品的使用（快捷欄、背包視窗、回城卷軸共用同一套規則）。 */
export function runHotbarCommand(s: Session, command: HotbarCommand): CommandResult {
  const { character } = s
  if (!character) return { ok: false, reason: 'no-character' }
  switch (command.type) {
    case 'set-hotbar': {
      const change = setHotbarSlot(s.hotbar, command.slot, command.entry, s.skills, s.items, s.learned)
      if (!change.ok) return change
      s.hotbar = change.hotbar
      return { ok: true }
    }
    case 'use-hotbar': {
      const slot = hotbarEntryAt(s.hotbar, command.slot)
      if (!slot.ok) return slot
      return slot.entry.kind === 'skill' ? useSkill(s, character, replacedSkillId(activeForm(s), command.slot, slot.entry.skillId), command.ally, command.monsterId) : useItem(s, character, slot.entry.itemId)
    }
    case 'use-item':
      return useItem(s, character, command.itemId, command.formId)
    case 'return-to-settlement': {
      const scroll = s.inventory.pack.find(({ itemId }) => s.items[itemId]?.use?.kind === 'return-to-settlement')
      return scroll ? useItem(s, character, scroll.itemId) : { ok: false, reason: 'item-not-found' }
    }
  }
}
