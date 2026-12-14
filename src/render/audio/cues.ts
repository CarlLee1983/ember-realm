import type { GameEvent } from '../../core/events'
import { isNotable } from '../../core/items'
import type { SoundCue } from '../../data/audio'

/** 這個核心事件要播哪個音效；沒有對應的事件（含未命中）回傳 null。 */
export function cueFor(event: GameEvent): SoundCue | null {
  switch (event.type) {
    case 'attack':
      if (!event.hit) return null
      return event.target.kind === 'player' ? 'hurt' : 'hit'
    case 'level-up':
      return 'level-up'
    case 'picked-up':
      return event.loot.kind === 'gold' ? 'coin' : null
    case 'loot-dropped':
      return event.loot.kind === 'item' && isNotable(event.loot.rarity) ? 'rare-drop' : null
    case 'player-died':
      return 'death'
    default:
      return null
  }
}
