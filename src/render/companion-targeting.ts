import type { Snapshot } from '../core/game'

export type CompanionTarget = number | 'all'
type SpellTarget = { slot: number; skillId: string; effectiveSkillId: string; spaceId: string }

// 場景的下一次點擊只交給一種指令。選敵狀態不存檔。
let pending: CompanionTarget | SpellTarget | null = null

function apply(next: typeof pending) {
  pending = next
  document.body.classList.remove('spell-over-monster')
  document.body.classList.toggle('picking-companion-target', next !== null && typeof next !== 'object')
  document.body.classList.toggle('picking-spell-target', next !== null && typeof next === 'object')
}

export const companionTargeting = {
  pending: (): CompanionTarget | null => typeof pending === 'object' ? null : pending,
  begin: (who: CompanionTarget) => apply(who),
  cancel: () => apply(null),
}

export const spellTargeting = {
  hoverMonster(hit: boolean) {
    document.body.classList.toggle('spell-over-monster', hit)
  },
  pending: (): SpellTarget | null => typeof pending === 'object' ? pending : null,
  begin: (spell: SpellTarget) => apply(spell),
  cancel() {
    if (spellTargeting.pending()) apply(null)
  },
  // 等待點擊時可能換掉快捷格，或因變身替換技能。點擊當下也要重新檢查。
  validate(state: Snapshot) {
    const spell = spellTargeting.pending()
    if (!spell) return null
    const entry = state.hotbar[spell.slot]
    if (state.character && state.character.hp > 0 && (state.spaceId ?? state.mapId) === spell.spaceId &&
        entry?.kind === 'skill' && !entry.formBlocked && entry.skill.id === spell.skillId &&
        entry.effectiveSkillId === spell.effectiveSkillId) return spell
    apply(null)
    return null
  },
}
