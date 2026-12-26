import { takeBoat } from '../boat'
import { useHearthRing } from '../hearth-ring'
import type { Session } from '../session'
import { runCharacterCommand } from './character'
import { runCompanionCommand } from './companions'
import { runFormCommand } from './forms'
import { runGearCommand } from './gear'
import { hire } from '../hiring'
import { runHotbarCommand } from './hotbar'
import { runPriestCommand } from './priest'
import { runQuestCommand } from '../quests'
import { teleport } from '../teleport'
import { runSettingsCommand } from './settings'
import { runTargetingCommand } from './targeting'
import type { Command, CommandResult } from './types'

export type { Command, CommandResult, RejectReason } from './types'

/** 依指令所屬的領域交給對應的處理函式。 */
export function executeCommand(s: Session, command: Command): CommandResult {
  switch (command.type) {
    case 'hearth-ring':
      return useHearthRing(s, command.action)
    case 'move':
    case 'attack':
    case 'pick-up':
    case 'interact':
      return runTargetingCommand(s, command)
    case 'equip':
    case 'unequip':
    case 'drop':
    case 'move-item':
    case 'enhance':
    case 'track-recipe':
    case 'craft':
    case 'buy':
    case 'sell':
    case 'sell-batch':
    case 'deposit':
    case 'withdraw':
      return runGearCommand(s, command)
    case 'set-hotbar':
    case 'use-hotbar':
    case 'use-item':
    case 'return-to-settlement':
      return runHotbarCommand(s, command)
    case 'restore-experience':
    case 'atone':
      return runPriestCommand(s, command)
    case 'companion-command':
      return runCompanionCommand(s, command)
    case 'end-form':
      return runFormCommand(s, command)
    case 'teleport':
      return teleport(s, command)
    case 'take-boat':
      return takeBoat(s)
    case 'hire':
      return hire(s, command)
    case 'accept-quest':
    case 'report-quest':
    case 'abandon-quest':
      return runQuestCommand(s, command)
    case 'set-casual-mode':
    case 'set-muted':
    case 'set-rates':
      return runSettingsCommand(s, command)
    case 'create-character':
    case 'allocate-points':
    case 'reset-attributes':
      return runCharacterCommand(s, command)
  }
}
