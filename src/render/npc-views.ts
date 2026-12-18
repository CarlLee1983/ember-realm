import Phaser from 'phaser'
import type { Point } from '../core/map'
import type { NpcSnapshot } from '../core/npcs'
import { actorBounds, feetOrigin, type ActorBounds } from './actor-bounds'
import { npcTexture } from './art'
import { depthOf, project } from './iso'
import { reducedFieldMotion } from './field-motion'
import { FrameDisplay } from './actor-sprite'
import { fullFrameKey } from './full-frames'
import { panelDepth, panelLayout, textColors } from './theme'

interface View {
  readonly display: FrameDisplay
  readonly texture: string
  close: boolean
  greeting: number
  elapsed?: number
  readonly id: string
  readonly at: Point
  readonly depth: number
  readonly bounds: ActorBounds
  readonly sprite: Phaser.GameObjects.Image
  readonly objects: Phaser.GameObjects.GameObject[]
}

/** NPC 由身分追蹤，視野內留住原來的問候及面向。 */
export class NpcViews {
  private readonly views = new Map<string, View>()

  constructor(private readonly scene: Phaser.Scene, npcs: readonly NpcSnapshot[]) {
    for (const npc of npcs) this.create(npc)
  }

  get size() { return this.views.size }

  private create(npc: NpcSnapshot): View {
    const { scene } = this
    const at = project(npc)
    const depth = depthOf(npc)
    const texture = npcTexture(npc.id, npc.role)
    const scale = texture.startsWith('illustrations/') ? 0.52 : 1.5
    const bounds = actorBounds(scene, texture, scale)
    const sprite = scene.add.image(at.x, at.y, texture).setOrigin(0.5, feetOrigin).setScale(scale).setDepth(depth)
    const name = scene.add
      .text(at.x, at.y - bounds.height - 2, npc.name, { ...panelLayout.labelFont, color: textColors.body, stroke: textColors.outline, strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(panelDepth - 1)
    const view = { id: npc.id, at, depth, bounds, sprite, texture, display: new FrameDisplay(sprite, scale),
      close: false, greeting: -Infinity, objects: [sprite, name] }
    this.views.set(npc.id, view)
    return view
  }

  private drop(view: View) {
    for (const object of view.objects) object.destroy()
    this.views.delete(view.id)
  }

  greet(npcs: readonly NpcSnapshot[], player: Point, time: number) {
    for (const view of this.views.values()) {
      if (!npcs.some(npc => npc.id === view.id)) this.drop(view)
    }
    for (const npc of npcs) {
      const view = this.views.get(npc.id) ?? this.create(npc)
      const { at, sprite, display, texture } = view
      const dx = player.x - at.x, dy = player.y - at.y
      if (Math.abs(dx) > 6 && dx * dx + 4 * dy * dy <= 110 * 110) sprite.setFlipX(dx > 0)
      const near = npc.inReach
      if (near && !view.close) view.greeting = time
      view.close = near
      // 沿用原先 600ms 的問候，持續站在攤位前不重播。
      const elapsed = time - view.greeting
      view.elapsed = elapsed >= 0 && elapsed < 600 ? elapsed : undefined
      const index = view.elapsed === undefined || reducedFieldMotion() ? 8 : 8 + Math.floor(elapsed / 75)
      display.show(texture, fullFrameKey(texture), index)
      display.project(at, 'walk')
    }
  }

  frames() {
    return Object.fromEntries([...this.views.values()].map(({ id, display, elapsed }) =>
      [id, display.frame(elapsed, elapsed === undefined ? undefined : 'melee')]))
  }

  textures(): Readonly<Record<string, string>> {
    return Object.fromEntries([...this.views.values()].map(view => [view.id, view.texture]))
  }

  /** 換地圖時整批丟掉。 */
  destroy() {
    for (const view of this.views.values()) this.drop(view)
  }

  /** 世界座標 world 上的 NPC id；重疊時取畫在最前面的。被更前面的東西（isCovered）蓋住的不算。 */
  npcAt(world: Point, isCovered: (depth: number) => boolean): string | null {
    let found: View | null = null
    for (const view of this.views.values()) {
      const { halfWidth, height } = view.bounds
      const inside = Math.abs(world.x - view.at.x) <= halfWidth && world.y >= view.at.y - height && world.y <= view.at.y + 4
      if (inside && !isCovered(view.depth) && (!found || view.depth > found.depth)) found = view
    }
    return found?.id ?? null
  }
}
