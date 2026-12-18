import type { Snapshot } from '../core/game'
import type { Point } from '../core/map'
import { PANEL_HEIGHT, project, VIEW } from './iso'

const height = VIEW.height - PANEL_HEIGHT

/** 以投影後的腳點裁切。保留首領的頭頂、名稱及畫面邊緣的點擊範圍。 */
export function nearView(at: Point, scroll: Point, margin = 192) {
  return at.x >= scroll.x - margin && at.x <= scroll.x + VIEW.width + margin &&
    at.y >= scroll.y - margin && at.y <= scroll.y + height + margin
}

/** 只縮小要畫的名單。模擬、戰鬥與 HUD 一律讀完整快照。 */
export function actorsInView(snapshot: Snapshot, scroll?: Point, margin?: number): Snapshot {
  if (snapshot.spaceId !== 'overland') return snapshot
  // 初次進場解碼時，Phaser 還未建立鏡頭。
  const hero = project(snapshot.player)
  const origin = scroll ?? { x: hero.x - VIEW.width / 2, y: hero.y - height / 2 }
  const near = (tile: Point) => nearView(project(tile), origin, margin)
  return { ...snapshot, monsters: snapshot.monsters.filter(near), npcs: snapshot.npcs.filter(near) }
}
