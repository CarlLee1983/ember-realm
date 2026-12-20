import Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { Point, Tile } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { enemySpell } from './enemy-spell'
import { reducedFieldMotion } from './field-motion'
import { project, TILE } from './iso'
import { diamond } from './map-layer'
import { palette } from './theme'

const accents: Readonly<Record<string, number>> = {
  hellfire: 0xffc05c, fire: 0xffb283, wind: 0xa6efdd, ice: 0xace4ff, thunder: 0xffea95,
  venom: 0xc4dc8a, bind: 0xffd8b2, lull: 0xe2baff, hush: 0xb8c0ff, arcane: 0xffabd6,
}

/** 先在地面平面轉向，再壓回菱形的縱橫比，讓斜向吐息的箭尖也對齊路徑。 */
function breathArrow(caster: Point, end: Tile) {
  const dx = end.x - caster.x
  const dy = end.y - caster.y
  const angle = Math.atan2(dx + dy, dx - dy)
  const x = Math.cos(angle)
  const y = Math.sin(angle)
  const aspect = TILE.height / TILE.width
  return (at: Point) => {
    const point = (ahead: number, side: number) => new Phaser.Math.Vector2(
      at.x + ahead * x - side * y,
      at.y + (ahead * y + side * x) * aspect,
    )
    return [point(-5, -9), point(8, 0), point(-5, 9)]
  }
}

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
    const marked: Tile[] = []
    for (const monster of monsters) {
      const cast = monster.casting
      if (!cast?.tiles.length) continue
      const progress = reducedFieldMotion() || !cast.castMs ? .5 : 1 - cast.remainingMs / cast.castMs
      const family = enemySpell(monster.kind, cast.name)
      const accent = accents[family ?? 'physical'] ?? 0xffb283
      const arrow = family === 'hellfire'
        ? breathArrow(monster, cast.tiles[cast.tiles.length - 1]) : undefined
      for (const [i, tile] of cast.tiles.entries()) {
        marked.push(tile)
        const at = project(tile)
        const rim = diamond(at, .94)
        this.ground.fillStyle(palette.castWarning, .3 + .12 * progress).fillPoints(rim, true)
        this.ground.lineStyle(1.4, arrow ? 0xff9551 : 0xff7860, .94).strokePoints(rim, true)
        const inset = diamond(at, .78 - (arrow ? .18 : .32) * progress)
        this.ground.lineStyle(1, accent, .42 + .28 * progress).strokePoints(inset, true)
        if (arrow) {
          const points = arrow(at)
          const heat = Math.max(0, 1 - Math.abs(progress * (cast.tiles.length - 1) - i))
          this.ground.lineStyle(5, 0xff492b, .48 + .24 * heat).strokePoints(points, false)
          this.ground.lineStyle(2, 0xffdf87, .74 + .26 * heat).strokePoints(points, false)
        }
      }
    }
    this.marked = marked
  }
}
