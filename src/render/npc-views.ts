import Phaser from 'phaser'
import type { Point } from '../core/map'
import type { NpcSnapshot } from '../core/npcs'
import { depthOf, project } from './iso'
import { npcColors, palette, panelDepth, panelLayout, textColors } from './theme'

/** 精靈的點擊範圍（相對於格心的像素）；涵蓋格心，點格子中央也算點到 NPC。 */
const hitBox = { left: -14, top: -36, width: 28, height: 40 }
const nameGap = 40

interface View {
  readonly id: string
  readonly at: Point
  readonly depth: number
}

/** NPC 的色塊佔位精靈，頭上常駐名稱；NPC 不會移動，每張地圖進場時建立一次。 */
export class NpcViews {
  private readonly views: View[]
  private readonly objects: Phaser.GameObjects.GameObject[] = []

  constructor(scene: Phaser.Scene, npcs: readonly NpcSnapshot[]) {
    this.views = npcs.map(npc => {
      const at = project(npc)
      const depth = depthOf(npc)
      const sprite = scene.add.graphics().setPosition(at.x, at.y).setDepth(depth)
      sprite.fillStyle(palette.monsterShadow, 0.3).fillEllipse(0, 0, 24, 12)
      sprite.fillStyle(npcColors[npc.role]).fillRect(-6, -26, 12, 22)
      sprite.fillStyle(palette.playerHead).fillRect(-5, -36, 10, 10)
      const name = scene.add
        .text(at.x, at.y - nameGap + 4, npc.name, { ...panelLayout.labelFont, color: textColors.body, stroke: textColors.outline, strokeThickness: 3 })
        .setOrigin(0.5, 1)
        .setDepth(panelDepth - 1)
      this.objects.push(sprite, name)
      return { id: npc.id, at, depth }
    })
  }

  /** 換地圖時整批丟掉。 */
  destroy() {
    for (const object of this.objects) object.destroy()
  }

  /** 世界座標 world 上的 NPC id；重疊時取畫在最前面的。被更前面的東西（isCovered）蓋住的不算。 */
  npcAt(world: Point, isCovered: (depth: number) => boolean): string | null {
    let found: View | null = null
    for (const view of this.views) {
      const inside =
        world.x >= view.at.x + hitBox.left &&
        world.x <= view.at.x + hitBox.left + hitBox.width &&
        world.y >= view.at.y + hitBox.top &&
        world.y <= view.at.y + hitBox.top + hitBox.height
      if (inside && !isCovered(view.depth) && (!found || view.depth > found.depth)) found = view
    }
    return found?.id ?? null
  }
}
