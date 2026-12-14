import { characterRules, levelCap } from '../core/character'
import type { Actor, GameEvent } from '../core/events'

/** 事件對應的訊息欄文字；沒有要顯示的事件回傳 null。monsterName 把怪物 id 轉成名稱。 */
export function describeEvent(event: GameEvent, monsterName: (id: number) => string): string | null {
  switch (event.type) {
    case 'attack': {
      const { attacker, target, hit, damage } = event
      if (attacker.kind === 'player') {
        const name = actorName(target, monsterName)
        return hit ? `你攻擊${name}，造成 ${damage} 點傷害` : `你的攻擊沒有命中${name}`
      }
      const name = actorName(attacker, monsterName)
      return hit ? `${name}攻擊你，造成 ${damage} 點傷害` : `${name}的攻擊沒有命中你`
    }
    case 'killed':
      return `你擊倒了${monsterName(event.monsterId)}`
    case 'exp-gained':
      return `獲得 ${event.amount} 點經驗`
    case 'level-up':
      return `升級了！現在是 ${event.newLevel} 級，獲得 ${characterRules.pointsPerLevel} 點屬性點`
    case 'level-cap-reached':
      return `已達等級上限 ${levelCap} 級，不再累積經驗`
    case 'player-died':
      return '你倒下了，在城鎮重生'
    case 'save-due':
      return null
  }
}

function actorName(actor: Actor, monsterName: (id: number) => string): string {
  return actor.kind === 'player' ? '你' : monsterName(actor.id)
}
