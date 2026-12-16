import { activeForm } from '../form-gear'
import { stopForm } from '../forms'
import type { Session } from '../session'
import type { CommandOf, CommandResult } from './types'

/** 手動解除形態：不退還卷軸；身上沒有形態回 no-form。 */
export function runFormCommand(s: Session, _command: CommandOf<'end-form'>): CommandResult {
  const { character } = s
  if (!character) return { ok: false, reason: 'no-character' }
  if (!activeForm(s)) return { ok: false, reason: 'no-form' }
  s.character = stopForm(s, character)
  return { ok: true }
}
