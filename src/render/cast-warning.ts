import Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { Tile } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { project } from './iso'
import { diamond } from './map-layer'
import { palette } from './theme'

/**
 * 怪物範圍施法前搖的地面預警：快照裡施法中的怪物帶著會被波及的格子（casting.tiles），每幀照畫，
 * 結算或取消後 casting 變 null，標記就跟著消失；怪物開始施法的事件（monster-spell-started）只用來累計次數給 E2E。
 */
export class CastWarning {
  private readonly ground: Phaser.GameObjects.Graphics
  private marked: readonly Tile[] = []
  private begun = 0

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(0)
  }

  /** 目前畫著的預警格子，給 E2E 觀察。 */
  get tiles(): readonly Tile[] {
    return this.marked
  }

  /** 到目前為止開始過幾次前搖，給 E2E 觀察（前搖只有幾秒，輪詢可能錯過）。 */
  get started(): number {
    return this.begun
  }

  onEvent(event: GameEvent) {
    if (event.type === 'monster-spell-started') this.begun += 1
  }

  update(monsters: readonly MonsterSnapshot[]) {
    this.ground.clear()
    this.marked = monsters.flatMap(monster => monster.casting?.tiles ?? [])
    for (const tile of this.marked) {
      const at = project(tile)
      this.ground.fillStyle(palette.castWarning, 0.4).fillPoints(diamond(at, 0.92), true)
      this.ground.lineStyle(1, palette.castWarning, 0.9).strokePoints(diamond(at, 0.92), true)
    }
  }
}
