import type { GameEvent } from '../../core/events'
import type { SoundCue } from '../../data/audio'
import { epicDrop, goldPickup, notableDrop } from '../notable'

/** 這個核心事件要播哪個音效；沒有對應的事件（含未命中）回傳 null。 */
export function cueFor(event: GameEvent): SoundCue | null {
  switch (event.type) {
    case 'attack':
      if (!event.hit) return null
      if (event.target.kind === 'companion') return null
      return event.target.kind === 'player' ? 'hurt' : 'hit'
    case 'level-up':
      return 'level-up'
    case 'picked-up':
      return goldPickup(event) ? 'coin' : null
    case 'loot-dropped':
      if (epicDrop(event)) return 'epic-drop'
      return notableDrop(event) ? 'rare-drop' : null
    case 'player-died':
      return 'death'
    default:
      return null
  }
}
