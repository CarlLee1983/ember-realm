import type { SaveRejection } from '../../core/save'
import type { BackupOutcome } from '../../persistence/save-store'
import { describeSaveRejection } from './labels'

/** 啟動時讀不出來的舊存檔；已備份（或等玩家確認取代保留的那份），畫面要告訴玩家。 */
export interface UnreadableSave {
  readonly reason: SaveRejection
  readonly detail?: string
  readonly backup: BackupOutcome
}

const legacyNotice = '這是舊版存檔，原文已保留，可從選項視窗匯出'
const legacyConflictNotice = '這是舊版存檔；保留位置已經有另一份舊版存檔，確認取代後這份才會被保留，並從新角色開始'

export function unreadableNotice({ reason, detail, backup }: UnreadableSave): string {
  if (reason !== 'unsupported-version') return `舊存檔無法讀取（${describeSaveRejection(reason, detail)}），已備份原檔，這次從新角色開始`
  return backup === 'copied' ? legacyNotice : legacyConflictNotice
}
