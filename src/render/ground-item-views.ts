import Phaser from 'phaser'
import { nearView } from './actor-window'
import { isNotableLoot } from './notable'
import { enhancedName } from '../core/items'
import type { GroundItemSnapshot, Loot } from '../core/loot'
import type { Point } from '../core/map'
import { artSizes } from '../data/art'
import { lootArt } from './art'
import { depthOf, project } from './iso'
import { colorValue, panelDepth, panelLayout, rarityColors, textColors } from './theme'

/** 道具圖示的點擊範圍（相對於它所在位置的像素）。 */
const hitBox = { left: -14, top: -26, width: 28, height: 30 }
/** 同一格有多件掉落物時，彼此錯開的水平距離（像素）。 */
const spread = 18
const labelGap = 24

/** 道具腳下依稀有度上色的圈（寬高，像素）；金幣不畫。 */
const rarityRing = { width: 22, height: 10 }

interface View {
  readonly sprite: Phaser.GameObjects.Container
  readonly icon: Phaser.GameObjects.Image
  readonly label: Phaser.GameObjects.Text | null
  at: Point
  depth: number
}

/** 地上掉落物：金幣堆或道具圖示，道具腳下的圈依稀有度上色；稀有以上多一個名稱標籤。 */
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

  get size() { return this.views.size }

  sync(items: readonly GroundItemSnapshot[], scroll?: Point) {
    const placed = this.placements(items)
    if (scroll) {
      for (const [id, at] of placed) if (!nearView(at, scroll)) placed.delete(id)
    }
    for (const [id, view] of this.views) {
      if (placed.has(id)) continue
      view.sprite.destroy()
      view.label?.destroy()
      this.views.delete(id)
    }
    for (const item of items) {
      const at = placed.get(item.id)
      if (!at) continue
      const view = this.views.get(item.id) ?? this.create(item)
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

  /** 給牆後剪影：每件掉落物畫著的圖示。 */
  figures() {
    return [...this.views.values()].map(({ sprite, icon }) => ({ container: sprite, image: icon, revision: 0 }))
  }

  /** 掉落物的世界座標，給 E2E 算點擊位置。 */
  pointOf(id: number): Point | null {
    return this.views.get(id)?.at ?? null
  }

  private create(item: GroundItemSnapshot): View {
    const { width, height, feetY } = artSizes.sprite
    const parts: Phaser.GameObjects.GameObject[] = [this.scene.add.ellipse(0, 0, 16, 8, 0x000000, 0.35)]
    if (item.loot.kind === 'item') {
      parts.push(this.scene.add.ellipse(0, 0, rarityRing.width, rarityRing.height).setStrokeStyle(1, colorValue(rarityColors[item.loot.rarity])))
    }
    const icon = this.scene.add.image(0, 0, lootArt(item.loot)).setDisplaySize(width, height).setOrigin(0.5, feetY / height)
    const sprite = this.scene.add.container(0, 0, [...parts, icon])
    const label = isNotableLoot(item.loot) ? this.createLabel(enhancedName(item.loot), rarityColors[item.loot.rarity]) : null
    const view = { sprite, icon, label, at: project(item), depth: depthOf(item) }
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
