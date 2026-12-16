import type { SummonEffect } from '../data/skills'
import type { CharacterState } from './character'
import { companionKindOf, replaceCompanion, spawnCompanion } from './companions'
import { companionSlotsOf } from './companion-slots'
import type { Session } from './session'

/** 施放前的名額檢查：同一技能的同伴還活著時只是刷新時限（不佔名額）；否則要裝得下全部（不部分召喚）。不夠就拒絕，MP 不扣。 */
export function checkSummon(s: Session, skillId: string, effect: SummonEffect): 'companion-slots-full' | null {
  if (s.companions.some(companion => companion.skillId === skillId)) return null
  const { used, total } = companionSlotsOf(s)
  return used + companionKindOf(s, effect.companionKind).slots * effect.count > total ? 'companion-slots-full' : null
}

/** 召喚：生成 count 隻（強度是施放者等級）；同一技能的同伴還活著就只刷新它們的時限，不新增、不回 HP。 */
export function castSummon(s: Session, state: CharacterState, skillId: string, effect: SummonEffect) {
  const expiresAt = s.timeMs + effect.durationMs
  const alive = s.companions.filter(companion => companion.skillId === skillId)
  if (alive.length > 0) {
    for (const companion of alive) replaceCompanion(s, { ...companion, expiresAt })
    return
  }
  for (let made = 0; made < effect.count; made += 1) spawnCompanion(s, { kind: effect.companionKind, power: state.level, skillId, expiresAt })
}
