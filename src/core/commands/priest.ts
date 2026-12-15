import { atone, restoreExperience } from '../priest'
import type { Session } from '../session'
import type { CommandOf, CommandResult } from './types'

/** 祭司的服務：經驗復原與贖罪。 */
export function runPriestCommand(s: Session, command: CommandOf<'restore-experience' | 'atone'>): CommandResult {
  return command.type === 'atone' ? atone(s) : restoreExperience(s, command.recordId)
}
