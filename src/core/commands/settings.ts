import { changeRates } from '../rates'
import { emit, type Session } from '../session'
import type { CommandOf, CommandResult } from './types'

type SettingsCommand = CommandOf<'set-casual-mode' | 'set-muted' | 'set-rates'>

/** 存檔層級的設定：休閒模式、靜音、倍率；有變動才發 save-due。 */
export function runSettingsCommand(s: Session, command: SettingsCommand): CommandResult {
  switch (command.type) {
    case 'set-casual-mode':
      if (!s.character) return { ok: false, reason: 'no-character' }
      if (command.enabled !== s.casualMode) {
        s.casualMode = command.enabled
        emit(s, { type: 'save-due' })
      }
      return { ok: true }
    case 'set-muted':
      if (command.muted !== s.muted) {
        s.muted = command.muted
        emit(s, { type: 'save-due' })
      }
      return { ok: true }
    case 'set-rates': {
      if (!s.character) return { ok: false, reason: 'no-character' }
      const change = changeRates(s.rates, command)
      if (!change.ok) return change
      s.rates = change.rates
      if (change.changed) emit(s, { type: 'save-due' })
      return { ok: true }
    }
  }
}
