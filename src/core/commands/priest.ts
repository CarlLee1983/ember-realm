import { restoreExperience } from '../priest'
import type { Session } from '../session'
import type { CommandOf, CommandResult } from './types'

/** 祭司的服務：經驗復原。 */
export function runPriestCommand(s: Session, command: CommandOf<'restore-experience'>): CommandResult {
  return restoreExperience(s, command.recordId)
}
