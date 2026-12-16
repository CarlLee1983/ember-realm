import type { ItemUse } from '../data/items'
import { clampVitals, type CharacterState } from './character'
import { activeForm, selectableForms } from './form-gear'
import { emit, playerStats, type Session } from './session'

export { activeForm, replacedSkillId, selectableForms, skillBlockedByForm, wornGear, type ActiveForm, type SelectableForm } from './form-gear'

/** needs-form：變身卷軸要帶形態 id（畫面先列選單）；form-unavailable：形態選不到（資料表沒有、階高過卷軸、等級不夠）；no-form：身上沒有形態可解除。（被形態封鎖的職業技能是施放拒絕 form-blocked，見 CastRejection。） */
export type FormRejection = 'needs-form' | 'form-unavailable' | 'no-form'

const playerActor = { kind: 'player' } as const

/** 形態變了：最大 HP 可能變小，目前 HP 夾回新上限；發形態變更事件與存檔事件（形態的剩餘時間要撐過重新載入）。 */
function announce(s: Session, state: CharacterState, formId: string | null): CharacterState {
  emit(s, { type: 'form-changed', formId, name: formId === null ? null : (s.forms[formId]?.name ?? formId) })
  emit(s, { type: 'save-due' })
  return clampVitals(state, playerStats(s, state))
}

/** 使用變身卷軸前的檢查：沒帶形態 id 回 needs-form（畫面先列選單，見 selectableForms），選不到的形態回 form-unavailable。 */
export function checkTransform(s: Session, state: CharacterState, use: Extract<ItemUse, { kind: 'transform' }>, formId: string | undefined): FormRejection | null {
  if (formId === undefined) return 'needs-form'
  return selectableForms(s.forms, s.formRules, use.tier, state.level).some(form => form.id === formId) ? null : 'form-unavailable'
}

/**
 * 進入形態：同時只有一個，新的取代舊的（時間重算、不疊加）；發狀態施加、形態變更與存檔事件。
 * 目前 HP 在最大 HP 變小時夾回新上限，回傳新的角色狀態。
 */
export function startForm(s: Session, state: CharacterState, formId: string, durationMs: number): CharacterState {
  const others = s.playerStatus.entries.filter(entry => entry.kind !== 'form')
  s.playerStatus = { ...s.playerStatus, entries: [...others, { kind: 'form', strength: 0, stacks: 1, endsAt: s.timeMs + durationMs, nextTickAt: 0, formId }] }
  emit(s, { type: 'status-applied', target: playerActor, status: 'form', durationMs })
  return announce(s, state, formId)
}

/** 解除形態（手動解除與死亡；不退還卷軸）：發狀態結束、形態變更與存檔事件，目前 HP 夾回新上限。沒有形態就原樣回傳。 */
export function stopForm(s: Session, state: CharacterState): CharacterState {
  if (!activeForm(s)) return state
  s.playerStatus = { ...s.playerStatus, entries: s.playerStatus.entries.filter(entry => entry.kind !== 'form') }
  emit(s, { type: 'status-ended', target: playerActor, status: 'form' })
  return announce(s, state, null)
}

/** 形態時間到（狀態結算已把它移除、發過狀態結束事件）：發形態變更與存檔事件，目前 HP 夾回新上限。 */
export function formExpired(s: Session, state: CharacterState): CharacterState {
  return announce(s, state, null)
}
