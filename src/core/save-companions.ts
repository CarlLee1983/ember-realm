import { z } from 'zod'
import { savedId } from './save-id'
import { restoreCompanion } from './companions'
import { activeForm, formEntry } from './form-gear'
import type { Session } from './session'

/** 存檔裡的一名傭兵（見 GLOSSARY「傭兵」）：只存雇用來源。種類 id 對得到唯一的雇用條目（一對一），所以不另存條目 id；位置、模式、目標與短時狀態都不存，載入時生成在玩家旁邊。 */
export const savedCompanionSchema = z.object({
  kind: savedId,
  /** 生成時的強度參數（雇用階級）。 */
  power: z.int().min(0),
  hp: z.int().min(1),
  /** 契約還剩多少遊戲毫秒；載入時接在新遊戲的時鐘上。 */
  remainingMs: z.int().min(1),
})

/** 存檔裡的形態（見 GLOSSARY「形態」）：形態 id 與還剩多少遊戲毫秒；沒有形態是 null。 */
export const savedFormSchema = z.object({ formId: savedId, remainingMs: z.int().min(1) }).nullable()

export type SavedCompanion = z.infer<typeof savedCompanionSchema>
export type SavedForm = z.infer<typeof savedFormSchema>

/** 目前存得下的同伴：只有雇用來源的（召喚物不存）。 */
export function savedCompanions(s: Session): SavedCompanion[] {
  return s.companions.flatMap(({ hireId, kind, power, hp, expiresAt }) => (hireId === null || expiresAt === null ? [] : [{ kind, power, hp, remainingMs: expiresAt - s.timeMs }]))
}

export function savedForm(s: Session): SavedForm {
  const form = activeForm(s)
  return form && { formId: form.id, remainingMs: form.endsAt - s.timeMs }
}

/**
 * 載入存檔的傭兵：沒有雇用條目引用的種類（資料表沒有，或是召喚物的種類）丟掉；剩餘契約夾在條目的整份契約內；HP 夾在 1 到有效最大值之間。
 * 不重驗名額與最低等級（見 GLOSSARY「名額」）。
 */
export function restoreCompanions(s: Session, saved: readonly SavedCompanion[]) {
  for (const { kind, power, hp, remainingMs } of saved) {
    const entry = Object.entries(s.hireEntries).find(([, other]) => other.kind === kind)
    if (entry) restoreCompanion(s, { kind, power, skillId: null, hireId: entry[0], expiresAt: s.timeMs + Math.min(remainingMs, entry[1].durationMs) }, hp)
  }
}

/** 一個形態能有的最長持續時間：能進入它的變身卷軸（階不低於形態的階）與職業技能給的持續時間中最長的；沒有任何來源就是 0。 */
function longestDuration(s: Session, formId: string, tier: number | undefined): number {
  const scrolls = Object.values(s.items).flatMap(({ use }) => (use?.kind === 'transform' && tier !== undefined && use.tier >= tier ? [use.durationMs] : []))
  const skills = Object.values(s.skills).flatMap(({ effect }) => (effect.kind === 'enter-form' && effect.formId === formId ? [effect.durationMs] : []))
  return Math.max(0, ...scrolls, ...skills)
}

/** 載入存檔的形態：資料表沒有、或沒有任何來源進得去的丟掉；剩餘時間夾在可能的最長持續時間內，接在新遊戲的時鐘上。 */
export function restoreForm(s: Session, saved: SavedForm) {
  if (!saved || !Object.hasOwn(s.forms, saved.formId)) return
  const longest = longestDuration(s, saved.formId, s.forms[saved.formId]?.tier)
  if (longest === 0) return
  s.playerStatus = { ...s.playerStatus, entries: [...s.playerStatus.entries, formEntry(saved.formId, s.timeMs, Math.min(saved.remainingMs, longest))] }
}
