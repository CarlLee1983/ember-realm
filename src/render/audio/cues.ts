import type { GameEvent } from '../../core/events'
import type { SoundCue, SpellCue } from '../../data/audio'
import type { SkillDef } from '../../data/skills'
import { enemySpell } from '../enemy-spell'
import { epicDrop, goldPickup, notableDrop } from '../notable'

/** 一次成功的施法只播一次。命中材質與怪物叫聲仍由攻擊的接觸時刻決定。 */
export function playerCastCue(skill?: SkillDef): SpellCue | null {
  if (!skill?.spell) return null
  const { effect } = skill
  switch (effect.kind) {
    case 'magic-damage': return 'cast-fire'
    case 'heal': return 'cast-heal'
    case 'buff': return effect.regenPercent ? 'cast-heal' : 'cast-ward'
    case 'shield': return 'cast-ward'
    case 'status': return effect.status === 'freeze' ? 'cast-ice' : 'cast-hex'
    default: return 'cast-arcane'
  }
}

export function enemyCastCue(kind: string, name: string, warming: boolean): SpellCue | null {
  const family = enemySpell(kind, name)
  if (!family || family === 'physical') return null
  if (family === 'hellfire') return warming ? 'hound-inhale' : 'hound-fire'
  if (warming) return 'cast-warning'
  switch (family) {
    case 'fire': return 'cast-fire'
    case 'ice': return 'cast-ice'
    case 'thunder':
    case 'wind': return 'cast-storm'
    case 'venom': return 'cast-venom'
    case 'arcane': return 'cast-arcane'
    default: return 'cast-hex'
  }
}

/** 這個核心事件要播哪個音效；沒有對應的事件（含未命中）回傳 null。 */
export function cueFor(event: GameEvent): SoundCue | null {
  switch (event.type) {
    case 'attack':
      if (!event.hit) return null
      return event.target.kind === 'monster' ? 'hit' : 'hurt'
    case 'level-up':
      return 'level-up'
    case 'picked-up':
      return goldPickup(event) ? 'coin' : null
    case 'loot-bagged':
    case 'loot-dropped':
      if (goldPickup(event)) return 'coin'
      if (epicDrop(event)) return 'epic-drop'
      return notableDrop(event) ? 'rare-drop' : null
    case 'player-died':
      return 'death'
    case 'returned-to-settlement':
      return event.source === 'hearth-ring' ? 'hearth' : 'recall'
    case 'returned-to-hunt':
      return 'hearth'
    case 'teleported':
      return 'waystone'
    default:
      return null
  }
}
