import type { RecoveryRules } from '../data/death'

/** 一筆復原紀錄：損失的經驗、死亡時的等級、死亡當下算好的價格與剩餘時間（遊戲時間）。 */
export interface RecoveryRecord {
  readonly id: number
  readonly expLost: number
  readonly level: number
  readonly price: number
  readonly remainingMs: number
}

export interface RecoveryLedger {
  readonly recoveryRecords: readonly RecoveryRecord[]
  /** 下一筆紀錄的編號；只增不減、不重複使用，畫面拿過期的編號才不會誤打到新紀錄。 */
  readonly nextRecordId: number
}

/** 復原價格：向上取整（損失經驗 × 死亡時等級查出的單價）。 */
export function recoveryPrice(rules: RecoveryRules, level: number, expLost: number): number {
  const unit = [...rules.pricePerExp].reverse().find(entry => entry.fromLevel <= level)?.price ?? rules.pricePerExp[0]?.price ?? 0
  return Math.ceil(expLost * unit)
}

/** 新增一筆紀錄（價格在這一刻算好）；超過上限時丟掉最舊的。 */
export function addRecord<T extends RecoveryLedger>(state: T, rules: RecoveryRules, level: number, expLost: number): { readonly state: T; readonly id: number } {
  const id = state.nextRecordId
  const record: RecoveryRecord = { id, expLost, level, price: recoveryPrice(rules, level, expLost), remainingMs: rules.durationMs }
  return { state: { ...state, recoveryRecords: [...state.recoveryRecords, record].slice(-rules.maxRecords), nextRecordId: id + 1 }, id }
}

/** 紀錄的剩餘時間過了 ms；到 0 的移除，回報過期的編號。 */
export function tickRecords<T extends RecoveryLedger>(state: T, ms: number): { readonly state: T; readonly expired: readonly number[] } {
  if (state.recoveryRecords.length === 0) return { state, expired: [] }
  const aged = state.recoveryRecords.map(record => ({ ...record, remainingMs: record.remainingMs - ms }))
  const expired = aged.filter(record => record.remainingMs <= 0).map(record => record.id)
  return { state: { ...state, recoveryRecords: aged.filter(record => record.remainingMs > 0) }, expired }
}

/** 讀檔：剩餘時間超過目前期限的夾回期限，筆數超過目前上限的丟掉最舊的（資料調整不該讓舊檔壞掉）。 */
export function restoreRecords(records: readonly RecoveryRecord[], rules: RecoveryRules): readonly RecoveryRecord[] {
  return records.slice(-rules.maxRecords).map(record => ({ ...record, remainingMs: Math.min(record.remainingMs, rules.durationMs) }))
}
