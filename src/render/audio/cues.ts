import type { GameEvent } from '../../core/events'
import type { SoundCue } from '../../data/audio'
import { epicDrop, goldPickup, notableDrop } from '../notable'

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
