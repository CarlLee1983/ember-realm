import Phaser from 'phaser'
import type { Point } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { monsterArt, monsterScale } from '../data/art'
import { ActorSprite, type Pose } from './actor-sprite'
import { depthOf, project } from './iso'
import { aggressiveMark, monsterStatusTints, palette, panelDepth, panelLayout, textColors } from './theme'

/** 精靈的點擊範圍（相對於格心的像素）；涵蓋格心，點格子中央也算點到怪。 */
const hitBox = { left: -14, top: -30, width: 28, height: 34 }
const targetBar = { width: 40, height: 5, gap: 18 }

/** 主動怪腳下的紅圈寬高（像素）。 */
const aggressiveRing = { width: 32, height: 14, thickness: 2 }

/** 怪物頭上的烙痕標示：「烙」加層數，貼在頭部右上。 */
const brandPrefix = '烙'
const brandMark = { dx: 12, color: '#ff9a8a' } as const

/** 種類的放大倍數：點擊範圍、血條位置都跟著它。 */
const scaleOf = (kind: string) => monsterScale[kind] ?? 1

interface View {
  readonly sprite: ActorSprite
  /** 頭上的烙痕層數文字（沒有烙痕時隱藏）。 */
  readonly brand: Phaser.GameObjects.Text
  readonly scale: number
  name: string
  position: Point
}

/** 怪物的精靈（圖依種類，主動怪腳下多一圈紅），加上選中怪物頭上的名稱與血條。 */
export class MonsterViews {
  private readonly views = new Map<number, View>()
  private readonly targetBars: Phaser.GameObjects.Graphics
  private readonly targetName: Phaser.GameObjects.Text

  constructor(private readonly scene: Phaser.Scene) {
    this.targetBars = scene.add.graphics().setDepth(panelDepth - 1)
    this.targetName = scene.add
      .text(0, 0, '', { ...panelLayout.labelFont, color: textColors.body, stroke: textColors.outline, strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(panelDepth - 1)
  }

  nameOf(id: number): string {
    return this.views.get(id)?.name ?? '怪物'
  }

  /** 怪物最後一次看到的位置；剛被擊殺、畫面還沒更新的怪物也查得到。 */
  positionOf(id: number): Point | null {
    return this.views.get(id)?.position ?? null
  }

  /** 怪物 id 朝世界像素座標 toward 出手（畫面還沒有這隻怪就略過）。 */
  attackToward(id: number, toward: Point, now: number) {
    this.views.get(id)?.sprite.attackToward(now, toward)
  }

  /** 每隻怪物頭上目前標的烙痕層數（怪物 id 對層數），給 E2E 觀察；沒有烙痕的不列。 */
  brands(): Readonly<Record<number, number>> {
    return Object.fromEntries([...this.views].filter(([, view]) => view.brand.visible).map(([id, view]) => [id, Number(view.brand.text.slice(brandPrefix.length))]))
  }

  /** 每隻怪物目前的姿勢，給 E2E 觀察。 */
  poses(now: number): Readonly<Record<number, Pose>> {
    return Object.fromEntries([...this.views].map(([id, view]) => [id, view.sprite.pose(now)]))
  }

  /** 世界座標 world 上的怪物 id；重疊時取畫在最前面（x + y 最大）的那隻。被更前面的東西（isCovered）蓋住的不算。 */
  monsterAt(world: Point, isCovered: (depth: number) => boolean): number | null {
    let found: { id: number; depth: number } | null = null
    for (const [id, view] of this.views) {
      const at = project(view.position)
      const top = hitBox.top * view.scale
      const inside =
        world.x >= at.x + hitBox.left * view.scale &&
        world.x <= at.x + (hitBox.left + hitBox.width) * view.scale &&
        world.y >= at.y + top &&
        world.y <= at.y + hitBox.top + hitBox.height
      const depth = depthOf(view.position)
      if (inside && !isCovered(depth) && (!found || depth > found.depth)) found = { id, depth }
    }
    return found?.id ?? null
  }

  /** 換地圖時清掉所有精靈：怪物 id 每張地圖各自從 1 編起，不能沿用上一張的。 */
  reset() {
    for (const view of this.views.values()) this.drop(view)
    this.views.clear()
  }

  sync(monsters: readonly MonsterSnapshot[], targetId: number | null, now: number) {
    const alive = new Set(monsters.map(monster => monster.id))
    for (const [id, view] of this.views) {
      if (alive.has(id)) continue
      this.drop(view)
      this.views.delete(id)
    }
    for (const monster of monsters) {
      const view = this.views.get(monster.id) ?? this.create(monster)
      view.position = { x: monster.x, y: monster.y }
      const at = project(view.position)
      view.sprite.update(now, at, depthOf(view.position))
      view.sprite.tint(monster.statuses.map(({ kind }) => monsterStatusTints[kind]).find(color => color !== undefined) ?? null)
      const stacks = monster.statuses.find(({ kind }) => kind === 'brand')?.stacks ?? 0
      view.brand.setVisible(stacks > 0).setText(`${brandPrefix}${stacks}`).setPosition(at.x + brandMark.dx, at.y + hitBox.top * view.scale - 2).setDepth(panelDepth - 1)
    }
    this.drawTarget(monsters.find(monster => monster.id === targetId) ?? null)
  }

  private create(monster: MonsterSnapshot): View {
    const texture = monsterArt[monster.kind]
    if (!texture) throw new Error(`怪物種類沒有美術：${monster.kind}`)
    const marks =
      monster.behaviour === 'aggressive'
        ? [this.scene.add.ellipse(0, 0, aggressiveRing.width, aggressiveRing.height).setStrokeStyle(aggressiveRing.thickness, aggressiveMark.ring)]
        : []
    const scale = scaleOf(monster.kind)
    const brand = this.scene.add.text(0, 0, '', { ...panelLayout.labelFont, color: brandMark.color, stroke: textColors.outline, strokeThickness: 3 }).setOrigin(0, 1).setVisible(false)
    const view = { sprite: new ActorSprite(this.scene, texture, marks, scale), brand, scale, name: monster.name, position: { x: monster.x, y: monster.y } }
    this.views.set(monster.id, view)
    return view
  }

  private drop(view: View) {
    view.sprite.destroy()
    view.brand.destroy()
  }

  private drawTarget(monster: MonsterSnapshot | null) {
    this.targetBars.clear()
    this.targetName.setVisible(monster !== null)
    if (!monster) return
    const at = project(monster)
    const top = at.y + hitBox.top * scaleOf(monster.kind) - targetBar.gap
    this.targetBars.fillStyle(palette.barBackground).fillRect(at.x - targetBar.width / 2, top, targetBar.width, targetBar.height)
    this.targetBars
      .fillStyle(palette.hpFill)
      .fillRect(at.x - targetBar.width / 2, top, (targetBar.width * monster.hp) / monster.maxHp, targetBar.height)
    this.targetName
      .setText(monster.name)
      .setColor(monster.behaviour === 'aggressive' ? aggressiveMark.name : textColors.body)
      .setPosition(at.x, top - 2)
  }
}
