import Phaser from 'phaser'
import { affectedMonsters } from '../core/area'
import { tileOf, type GameMap, type Point } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import type { TargetShape } from '../core/skills'
import { project } from './iso'
import { diamond } from './map-layer'
import { palette, panelDepth } from './theme'

/** 直線預覽的線寬（像素）：一格寬。 */
const lineThickness = 12

/**
 * 選目標的範圍預覽：滑鼠停在快捷欄的範圍技能上時，把它會打到的地面（圓形的格子、直線的長度）畫出來，
 * 受影響的怪物腳下加一圈。誰會被打到由核心的 affectedMonsters 算，這裡只畫，不重寫範圍規則。
 */
export class SkillPreview {
  private readonly ground: Phaser.GameObjects.Graphics
  private readonly rings: Phaser.GameObjects.Graphics
  private ids: readonly number[] = []

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(0)
    this.rings = scene.add.graphics().setDepth(panelDepth - 2)
  }

  /** 目前預覽中會被打到的怪物 id，給 E2E 觀察。 */
  get affected(): readonly number[] {
    return this.ids
  }

  /** shape 為 null 表示沒有要預覽的技能；targetId 是玩家選中的怪物。 */
  update(shape: TargetShape | null, map: GameMap | null, player: Point, monsters: readonly MonsterSnapshot[], targetId: number | null) {
    this.ground.clear()
    this.rings.clear()
    this.ids = shape && map ? affectedMonsters(map, monsters, player, shape, targetId) : []
    if (!shape || shape.kind === 'single') return
    const target = monsters.find(monster => monster.id === targetId)
    if (shape.kind === 'line') {
      if (target) this.drawLine(player, target, shape.length)
    } else if (shape.kind === 'self-circle' || target) {
      this.drawCircle(shape.kind === 'target-circle' && target ? target : player, shape.radius)
    }
    for (const monster of monsters.filter(({ id }) => this.ids.includes(id))) {
      const at = project(monster)
      this.rings.lineStyle(2, palette.previewMonster).strokeEllipse(at.x, at.y, 36, 16)
    }
  }

  private drawCircle(center: Point, radius: number) {
    const middle = tileOf(center)
    for (let y = middle.y - radius; y <= middle.y + radius; y++) {
      for (let x = middle.x - radius; x <= middle.x + radius; x++) {
        this.ground.fillStyle(palette.previewTile, 0.22).fillPoints(diamond(project({ x, y }), 0.92), true)
      }
    }
  }

  private drawLine(from: Point, to: Point, length: number) {
    const start = tileOf(from)
    const end = tileOf(to)
    const norm = Math.hypot(end.x - start.x, end.y - start.y)
    if (norm === 0) return
    const tip = project({ x: start.x + ((end.x - start.x) / norm) * length, y: start.y + ((end.y - start.y) / norm) * length })
    const origin = project(start)
    this.ground.lineStyle(lineThickness, palette.previewTile, 0.35).lineBetween(origin.x, origin.y, tip.x, tip.y)
  }
}
