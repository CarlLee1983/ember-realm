import type { ClassDef, Classes } from '../data/classes'
import type { MonsterKinds } from '../data/monsters'
import type { Quests } from '../data/quests'
import { lacksRequiredWeapon } from './firing'
import { skillBlockedByForm, type ActiveForm } from './form-gear'
import type { Items } from './items'
import { checkStarterKit } from './starter-kit'
import type { Skills } from './skills'
import type { World } from './world'

/** class-not-allowed：職業的技能清單沒有這個技能；level-too-low：低於該職業的最低學習等級；already-learned：已經學過。檢查順序即這個排列。 */
export type LearnRejection = 'class-not-allowed' | 'level-too-low' | 'already-learned'

export type LearnStatus = 'learnable' | LearnRejection

/** 技能書的取得來源：城鎮商人販售、怪物掉落，或等級任務的獎勵。 */
export type SkillSource = 'shop' | 'drop' | 'quest'

/** 技能書用在這個角色身上會怎樣；通過才會消耗書。 */
export function checkLearn(classDef: ClassDef, level: number, learned: readonly string[], skillId: string): LearnRejection | null {
  const entry = classDef.skills.find(candidate => candidate.skillId === skillId)
  if (!entry) return 'class-not-allowed'
  if (level < entry.minLevel) return 'level-too-low'
  return learned.includes(skillId) ? 'already-learned' : null
}

/** 建角時直接學會的技能。 */
export function starterSkillIds(classDef: ClassDef): readonly string[] {
  return classDef.skills.filter(entry => entry.starter).map(entry => entry.skillId)
}

/** 從存檔還原已學技能：資料表沒有的、或不在這個職業技能清單裡的技能（存檔來自別的版本或被改過）丟掉，重複的只留一個。 */
export function restoreLearned(saved: readonly string[], skills: Skills, classDef: ClassDef | undefined): readonly string[] {
  return [...new Set(saved)].filter(skillId => Object.hasOwn(skills, skillId) && classDef?.skills.some(entry => entry.skillId === skillId))
}

/** 職業的技能清單、技能書與起始配備引用的技能、道具都要在資料表裡；不在就是資料錯誤。 */
export function checkLearningData(classes: Classes, skills: Skills, items: Items): void {
  for (const [classId, classDef] of Object.entries(classes)) {
    for (const { skillId } of classDef.skills) if (!skills[skillId]) throw new Error(`職業 ${classId} 的技能清單引用了不存在的技能：${skillId}`)
    checkStarterKit(classDef.starterKit, items, skills, starterSkillIds(classDef))
  }
  for (const [itemId, { use }] of Object.entries(items)) if (use?.kind === 'learn-skill' && !skills[use.skillId]) throw new Error(`技能書 ${itemId} 指向不存在的技能：${use.skillId}`)
}

/** 每個技能的書從哪裡拿得到：商人的價目、怪物掉寶表與任務獎勵都看（書與技能一對一）；起手技能沒有書，也就沒有來源。 */
export function skillSources(items: Items, world: World, monsterKinds: MonsterKinds, quests: Quests): Readonly<Record<string, readonly SkillSource[]>> {
  const sold = new Set(Object.values(world.maps).flatMap(map => map.npcs.flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : []))))
  const dropped = new Set(Object.values(monsterKinds).flatMap(kind => (kind.loot?.entries ?? []).map(entry => entry.itemId)))
  const rewarded = new Set(quests.flatMap(quest => quest.rewards.map(reward => reward.itemId)))
  return Object.fromEntries(
    Object.entries(items).flatMap(([itemId, { use }]) =>
      use?.kind === 'learn-skill' ? [[use.skillId, [...(sold.has(itemId) ? ['shop' as const] : []), ...(dropped.has(itemId) ? ['drop' as const] : []), ...(rewarded.has(itemId) ? ['quest' as const] : [])]]] : [],
    ),
  )
}

/** 背包裡一本技能書的學習狀態；minLevel 是這個職業的最低學習等級，職業沒有這個技能為 null。 */
export interface LearnInfo {
  readonly skillId: string
  readonly name: string
  readonly status: LearnStatus
  readonly minLevel: number | null
}

export function learnInfo(items: Items, skills: Skills, classDef: ClassDef, level: number, learned: readonly string[], itemId: string): LearnInfo | null {
  const use = items[itemId]?.use
  if (use?.kind !== 'learn-skill') return null
  return {
    skillId: use.skillId,
    name: skills[use.skillId]?.name ?? use.skillId,
    status: checkLearn(classDef, level, learned, use.skillId) ?? 'learnable',
    minLevel: classDef.skills.find(entry => entry.skillId === use.skillId)?.minLevel ?? null,
  }
}

/** 技能視窗的一列：這個職業的一個技能、學習等級、目前能不能學與書的來源。 */
export interface ClassSkillSnapshot {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly mpCost: number
  readonly cooldownMs: number
  readonly minLevel: number
  readonly starter: boolean
  /** 被動技能：學會就生效、不進快捷欄；技能視窗另列一區。 */
  readonly passive: boolean
  readonly status: LearnStatus
  readonly sources: readonly SkillSource[]
  /** 技能要求的武器類型 id；沒有限制為空陣列（畫面用 Game.weaponTypes 查名稱）。 */
  readonly requiresWeapon: readonly string[]
  /** 手上的武器（含形態的武器類別限制）不符技能的要求：技能視窗灰顯並說明原因。 */
  readonly weaponMismatch: boolean
  /** 目前的形態封鎖這個技能（見 skillBlockedByForm）：技能視窗灰顯並說明原因。 */
  readonly formBlocked: boolean
}

/** 技能視窗灰顯用的現況：手上武器的類型 id（沒武器為 null）與目前的形態。 */
export interface SkillGate {
  readonly weaponTypeId: string | null
  readonly form: ActiveForm | null
}

export function classSkillSnapshots(classDef: ClassDef, skills: Skills, level: number, learned: readonly string[], sources: Readonly<Record<string, readonly SkillSource[]>>, gate: SkillGate): readonly ClassSkillSnapshot[] {
  return classDef.skills.flatMap(({ skillId, minLevel, starter }) => {
    const skill = skills[skillId]
    if (!skill) return []
    const { name, description, mpCost, cooldownMs } = skill
    return [{ id: skillId, name, description, mpCost, cooldownMs, minLevel, starter: starter === true, passive: skill.effect.kind === 'passive', status: checkLearn(classDef, level, learned, skillId) ?? ('learnable' as const), sources: sources[skillId] ?? [], requiresWeapon: skill.requiresWeapon ?? [], weaponMismatch: lacksRequiredWeapon(skill.requiresWeapon, gate.weaponTypeId), formBlocked: gate.form !== null && skillBlockedByForm(gate.form.def.skillRule, skillId, skill) }]
  })
}
