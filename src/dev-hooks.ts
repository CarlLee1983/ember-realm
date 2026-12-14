import type { Game } from './core/game'

/**
 * 只在開發／測試模式用：包住 drainEvents，記錄每個 attack 事件發生當下，
 * 出手雙方（玩家與那隻怪）在核心快照中的距離，給 E2E 斷言「出手時兩者相鄰」。
 */
export function recordAttackDistances(game: Game, distances: number[]): Game {
  const lastSeen = new Map<number, { x: number; y: number }>()
  return {
    ...game,
    drainEvents() {
      const events = game.drainEvents()
      const { player, monsters } = game.snapshot()
      for (const monster of monsters) lastSeen.set(monster.id, monster)
      for (const event of events) {
        if (event.type !== 'attack') continue
        const monsterId = event.attacker.kind === 'monster' ? event.attacker.id : event.target.kind === 'monster' ? event.target.id : null
        const monster = monsterId === null ? undefined : lastSeen.get(monsterId)
        if (monster) distances.push(Math.hypot(monster.x - player.x, monster.y - player.y))
      }
      return events
    },
  }
}
