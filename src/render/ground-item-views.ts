import Phaser from 'phaser'
import { isNotable } from '../core/items'
import type { GroundItemSnapshot, Loot } from '../core/loot'
import type { Point } from '../core/map'
import { depthOf, project } from './iso'
import { colorValue, goldColor, palette, panelDepth, panelLayout, rarityColors, textColors } from './theme'

/** 道具色塊的點擊範圍（相對於它所在位置的像素）。 */
const hitBox = { left: -10, top: -20, width: 20, height: 24 }
/** 同一格有多件掉落物時，彼此錯開的水平距離（像素）。 */
const spread = 18
const labelGap = 24

interface View {
  readonly sprite: Phaser.GameObjects.Graphics
  readonly label: Phaser.GameObjects.Text | null
  at: Point
  depth: number
}

const colorOf = (loot: Loot) => colorValue(loot.kind === 'gold' ? goldColor : rarityColors[loot.rarity])

/** 地上掉落物的色塊佔位：金幣是圓、道具是菱形，顏色依稀有度；稀有以上多一個名稱標籤。 */
export class GroundItemViews {
  private readonly views = new Map<number, View>()

  constructor(private readonly scene: Phaser.Scene) {}

  /** 掉落物在世界座標中的位置；同格的多件依序左右錯開，才不會疊成一件點不到。 */
  private placements(items: readonly GroundItemSnapshot[]): Map<number, Point> {
    const tileKey = (item: GroundItemSnapshot) => `${item.x},${item.y}`
    const sizes = new Map<string, number>()
    for (const item of items) sizes.set(tileKey(item), (sizes.get(tileKey(item)) ?? 0) + 1)
    const placedOnTile = new Map<string, number>()
    return new Map(
      items.map(item => {
        const index = placedOnTile.get(tileKey(item)) ?? 0
        placedOnTile.set(tileKey(item), index + 1)
        const base = project(item)
        return [item.id, { x: base.x + (index - ((sizes.get(tileKey(item)) ?? 1) - 1) / 2) * spread, y: base.y }]
      }),
    )
  }

  sync(items: readonly GroundItemSnapshot[]) {
    const alive = new Set(items.map(item => item.id))
    for (const [id, view] of this.views) {
      if (alive.has(id)) continue
      view.sprite.destroy()
      view.label?.destroy()
      this.views.delete(id)
    }
    const placed = this.placements(items)
    for (const item of items) {
      const view = this.views.get(item.id) ?? this.create(item)
      const at = placed.get(item.id)
      if (!at) continue
      view.at = at
      view.depth = depthOf(item) - 0.01
      view.sprite.setPosition(at.x, at.y).setDepth(view.depth)
      view.label?.setPosition(at.x, at.y - labelGap)
    }
  }

  /** 世界座標 world 上的掉落物 id；重疊時取畫在最前面的。被更前面的東西（isCovered）蓋住的不算。 */
  itemAt(world: Point, isCovered: (depth: number) => boolean): number | null {
    let found: { id: number; depth: number } | null = null
    for (const [id, { at, depth }] of this.views) {
      const inside =
        world.x >= at.x + hitBox.left &&
        world.x <= at.x + hitBox.left + hitBox.width &&
        world.y >= at.y + hitBox.top &&
        world.y <= at.y + hitBox.top + hitBox.height
      if (inside && !isCovered(depth) && (!found || depth > found.depth)) found = { id, depth }
    }
    return found?.id ?? null
  }

  /** 掉落物的世界座標，給 E2E 算點擊位置。 */
  pointOf(id: number): Point | null {
    return this.views.get(id)?.at ?? null
  }

  private create(item: GroundItemSnapshot): View {
    const color = colorOf(item.loot)
    const sprite = this.scene.add.graphics()
    sprite.fillStyle(palette.monsterShadow, 0.3).fillEllipse(0, 0, 16, 8)
    if (item.loot.kind === 'gold') {
      sprite.fillStyle(color).fillCircle(0, -6, 6)
    } else {
      sprite.fillStyle(color).fillPoints([new Phaser.Math.Vector2(0, -16), new Phaser.Math.Vector2(7, -8), new Phaser.Math.Vector2(0, 0), new Phaser.Math.Vector2(-7, -8)], true)
      sprite.lineStyle(1, palette.buildingOutline, 0.6).strokePoints([new Phaser.Math.Vector2(0, -16), new Phaser.Math.Vector2(7, -8), new Phaser.Math.Vector2(0, 0), new Phaser.Math.Vector2(-7, -8)], true)
    }
    const showLabel = item.loot.kind === 'item' && isNotable(item.loot.rarity)
    const label = showLabel && item.loot.kind === 'item' ? this.createLabel(item.loot.name, rarityColors[item.loot.rarity]) : null
    const view = { sprite, label, at: project(item), depth: depthOf(item) }
    this.views.set(item.id, view)
    return view
  }

  private createLabel(name: string, color: string): Phaser.GameObjects.Text {
    return this.scene.add
      .text(0, 0, name, { ...panelLayout.labelFont, fontSize: '11px', color, stroke: textColors.outline, strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(panelDepth - 1)
  }
}
