import Phaser from 'phaser'
import type { Point } from '../core/map'
import { palette } from './theme'

/** 飛行物的種類：箭（遠程武器）與法術（魔法傷害）。核心只回報「遠程」「魔法」旗標，飛行動畫由畫面自己畫。 */
export type Flight = 'arrow' | 'spell'

const flightMs = 220

/** 從世界像素座標 from 飛到 to：箭是一根帶箭頭的線、朝飛行方向；法術是一顆發光的球。飛完就消失。 */
export function flyProjectile(scene: Phaser.Scene, from: Point, to: Point, kind: Flight, depth: number): void {
  const shape = scene.add.graphics().setDepth(depth)
  if (kind === 'arrow') {
    shape.lineStyle(2, palette.arrow).lineBetween(-8, 0, 5, 0)
    shape.fillStyle(palette.arrow).fillTriangle(9, 0, 4, -3, 4, 3)
  } else {
    shape.fillStyle(palette.spell, 0.35).fillCircle(0, 0, 8)
    shape.fillStyle(palette.spell).fillCircle(0, 0, 4)
  }
  shape.setPosition(from.x, from.y).setRotation(Math.atan2(to.y - from.y, to.x - from.x))
  scene.tweens.add({ targets: shape, x: to.x, y: to.y, duration: flightMs, onComplete: () => shape.destroy() })
}
