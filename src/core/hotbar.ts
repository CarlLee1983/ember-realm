import { hotbarPageSize, hotbarSize, type Hotbar, type HotbarEntry } from '../data/hotbar'
import { freezeDeep } from './events'
import { replacedSkillId, skillBlockedByForm, type ActiveForm } from './form-gear'
import { countInPack, type PackEntry } from './inventory'
import { itemInfo, type ItemInfo, type Items } from './items'
import { skillSnapshot, type Skills, type SkillSnapshot } from './skills'

export { hotbarPageSize, hotbarSize, type Hotbar, type HotbarEntry }

/** not-learned：技能在資料表裡，但這個角色還沒學會；passive-skill：被動技能學會就生效，不進快捷欄。 */
export type HotbarRejection = 'invalid-slot' | 'empty-slot' | 'unknown-skill' | 'not-learned' | 'passive-skill' | 'item-not-found' | 'not-usable'

export type HotbarSlotSnapshot =
  /** effectiveSkillId：形態「替換」時這一格實際施放的技能（畫面顯示它的圖示），其餘等於 skill.id；formBlocked：目前的形態封鎖了這一格（畫面灰顯，按下會被拒 form-blocked）。 */
  | { readonly kind: 'skill'; readonly skill: SkillSnapshot; readonly effectiveSkillId: string; readonly formBlocked: boolean }
  /** quantity 是背包裡目前的數量；用完了格子仍留著，顯示 0。 */
  | { readonly kind: 'item'; readonly item: ItemInfo; readonly quantity: number }
  | null

export const emptyHotbar: Hotbar = Array.from({ length: hotbarSize }, () => null)

/** 這一格是否存在（0 起算的整數，小於格數）。 */
function isSlot(slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot < hotbarSize
}

/** 放得進快捷欄的條件：技能存在、已學會而且不是被動，或道具存在且是有效果的消耗品。 */
function checkEntry(entry: HotbarEntry, skills: Skills, items: Items, learned: readonly string[]): 'unknown-skill' | 'not-learned' | 'passive-skill' | 'item-not-found' | 'not-usable' | null {
  if (entry.kind === 'skill') {
    const skill = Object.hasOwn(skills, entry.skillId) ? skills[entry.skillId] : undefined
    if (!skill) return 'unknown-skill'
    if (skill.effect.kind === 'passive') return 'passive-skill'
    return learned.includes(entry.skillId) ? null : 'not-learned'
  }
  const def = Object.hasOwn(items, entry.itemId) ? items[entry.itemId] : undefined
  if (!def) return 'item-not-found'
  return def.use ? null : 'not-usable'
}

export type HotbarChange = { readonly ok: true; readonly hotbar: Hotbar } | { readonly ok: false; readonly reason: HotbarRejection }

/** 設定第 slot 格（0 起算）；entry 為 null 就清空。 */
export function setHotbarSlot(hotbar: Hotbar, slot: number, entry: HotbarEntry | null, skills: Skills, items: Items, learned: readonly string[]): HotbarChange {
  if (!isSlot(slot)) return { ok: false, reason: 'invalid-slot' }
  const reason = entry && checkEntry(entry, skills, items, learned)
  if (reason) return { ok: false, reason }
  return { ok: true, hotbar: hotbar.map((current, index) => (index === slot ? entry && { ...entry } : current)) }
}

/** 第 slot 格的內容：格子不存在或是空的，回傳對應的拒絕原因。 */
export function hotbarEntryAt(hotbar: Hotbar, slot: number): { readonly ok: true; readonly entry: HotbarEntry } | { readonly ok: false; readonly reason: 'invalid-slot' | 'empty-slot' } {
  if (!isSlot(slot)) return { ok: false, reason: 'invalid-slot' }
  const entry = hotbar[slot]
  return entry ? { ok: true, entry } : { ok: false, reason: 'empty-slot' }
}

/** 從存檔還原：資料表沒有或還沒學會的技能、資料表沒有的道具（存檔來自別的版本）清成空格，格數補齊或截到固定大小。 */
export function restoreHotbar(saved: Hotbar, skills: Skills, items: Items, learned: readonly string[]): Hotbar {
  return emptyHotbar.map((_, index) => {
    const entry = saved[index]
    return entry && checkEntry(entry, skills, items, learned) === null ? { ...entry } : null
  })
}

/** 起始配置引用的技能（要是已學的）與道具都要在資料表裡；不合就是資料錯誤。 */
export function checkHotbarData(hotbar: Hotbar, skills: Skills, items: Items, learned: readonly string[]): void {
  for (const entry of hotbar) {
    if (!entry) continue
    if (checkEntry(entry, skills, items, learned)) throw new Error(`快捷欄引用的${entry.kind === 'skill' ? '技能' : '道具'}不存在、還沒學會或不能使用：${entry.kind === 'skill' ? entry.skillId : entry.itemId}`)
  }
}

export function hotbarSnapshot(hotbar: Hotbar, skills: Skills, cooldowns: Readonly<Record<string, number>>, now: number, pack: readonly PackEntry[], items: Items, form: ActiveForm | null): readonly HotbarSlotSnapshot[] {
  const slots = hotbar.map((entry, slot): HotbarSlotSnapshot => {
    if (!entry) return null
    if (entry.kind === 'skill') {
      const skill = skills[entry.skillId]
      if (!skill) return null
      const effectiveSkillId = replacedSkillId(form, slot, entry.skillId)
      const effective = skills[effectiveSkillId]
      return { kind: 'skill', skill: skillSnapshot(entry.skillId, skill, cooldowns[entry.skillId] ?? 0, now), effectiveSkillId, formBlocked: form !== null && effective !== undefined && skillBlockedByForm(form.def.skillRule, effectiveSkillId, effective) }
    }
    const item = itemInfo(items, entry.itemId)
    return item ? { kind: 'item', item, quantity: countInPack(pack, entry.itemId) } : null
  })
  return freezeDeep(slots)
}
