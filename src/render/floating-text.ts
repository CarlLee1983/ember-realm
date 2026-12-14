import Phaser from 'phaser'
import type { Point } from '../core/map'
import { panelLayout, textColors } from './theme'

const riseDistance = 28
const lifetimeMs = 900

/** 在世界座標 at 冒出一段往上飄、淡出後消失的文字。 */
export function floatText(scene: Phaser.Scene, at: Point, text: string, color: string, depth: number): void {
  const label = scene.add
    .text(at.x, at.y, text, { ...panelLayout.labelFont, fontSize: '14px', color, stroke: textColors.outline, strokeThickness: 3 })
    .setOrigin(0.5, 1)
    .setDepth(depth)
  scene.tweens.add({
    targets: label,
    y: at.y - riseDistance,
    alpha: 0,
    duration: lifetimeMs,
    onComplete: () => label.destroy(),
  })
}
