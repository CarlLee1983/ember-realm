import type { RallyEffect, SkillDef } from '../data/skills'
import { buffCompanion } from './ally-effects'
import { replaceCompanion } from './companions'
import { inSafeZone } from './map'
import type { MonsterState } from './monsters'
import type { Session } from './session'
import type { SkillRejection } from './skills'

/** 號令與喚歸的施放前檢查（不扣 MP）：沒有同伴；號令另外要有已鎖定的目標，而且它不在安全區內。 */
export function checkCompanionSkill(s: Session, skill: SkillDef, target: MonsterState | undefined): Extract<SkillRejection, 'no-companions' | 'no-target-in-range' | 'target-not-attackable'> | null {
  const { effect } = skill
  if (effect.kind !== 'rally' && effect.kind !== 'recall') return null
  if (s.companions.length === 0) return 'no-companions'
  if (effect.kind === 'recall') return null
  if (!target) return 'no-target-in-range'
  return inSafeZone(s.map, target.position) ? 'target-not-attackable' : null
}

/** 號令：全部同伴立即改為攻擊目標（同「攻擊指定目標」的指令），並（資料給了就）同時得到增益。 */
export function castRally(s: Session, skillId: string, skill: SkillDef, effect: RallyEffect, target: MonsterState) {
  for (const { id } of s.companions) {
    const companion = s.companions.find(other => other.id === id)
    if (!companion) continue
    replaceCompanion(s, { ...companion, mode: 'attack', target: target.id })
    if (effect.buff) buffCompanion(s, id, skillId, skill.name, effect.buff)
  }
}
