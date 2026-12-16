import { comboRules } from '../data/status'
import type { SkillDef } from '../data/skills'
import type { StatusState } from './status'
import { stacksOf } from './status'
import { activePassives, learnedPassives } from './passives'
import { playerWeapon } from './form-gear'
import { inflictOnPlayer } from './status-effects'
import { playerStats, type Session } from './session'
import type { CharacterState } from './character'

/** 連擊層數目前的窗口與上限：基礎值加上條件成立的連舞類被動。 */
function comboLimits(s: Session, state: CharacterState): { readonly windowMs: number; readonly maxStacks: number } {
  const passives = activePassives(learnedPassives(s.skills, s.learned), { hp: state.hp, hpMax: playerStats(s, state).hpMax, weaponType: playerWeapon(s).typeId })
  return { windowMs: comboRules.windowMs + passives.comboWindowMs, maxStacks: comboRules.maxStacks + passives.comboMaxStacks }
}

/** 連擊技成功施放：加層數並把窗口刷新；沒有連擊加層的技能什麼都不做。 */
export function gainCombo(s: Session, state: CharacterState, skill: SkillDef) {
  if (skill.comboGain === undefined) return
  const { windowMs, maxStacks } = comboLimits(s, state)
  inflictOnPlayer(s, 'combo', 0, windowMs, maxStacks, skill.comboGain)
}

/** 技能要求的連擊層數不夠就拒絕；沒有要求就通過。 */
export function checkCombo(s: Session, skill: SkillDef): 'combo-insufficient' | null {
  return skill.requiresCombo !== undefined && stacksOf(s.playerStatus, 'combo') < skill.requiresCombo ? 'combo-insufficient' : null
}

/** 連擊層數給攻擊速度的百分點（併進速度通道）。 */
export function comboSpeedBonus(status: StatusState): number {
  return stacksOf(status, 'combo') * comboRules.attackSpeedPerStack
}
