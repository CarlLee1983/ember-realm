import Phaser from 'phaser'
import type { Point } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { depthOf, project } from './iso'
import { aggressiveMark, defaultMonsterLook, monsterLooks, palette, panelDepth, panelLayout, textColors } from './theme'

/** 精靈的點擊範圍（相對於格心的像素）；涵蓋格心，點格子中央也算點到怪。 */
const hitBox = { left: -14, top: -30, width: 28, height: 34 }
const targetBar = { width: 40, height: 5, gap: 18 }

interface View {
  readonly sprite: Phaser.GameObjects.Graphics
  name: string
  position: Point
}

/** 怪物的色塊佔位精靈（外觀依種類，主動怪頭上多一對紅角），加上選中怪物頭上的名稱與血條。 */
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

  /** 世界座標 world 上的怪物 id；重疊時取畫在最前面（x + y 最大）的那隻。被更前面的東西（isCovered）蓋住的不算。 */
  monsterAt(world: Point, isCovered: (depth: number) => boolean): number | null {
    let found: { id: number; depth: number } | null = null
    for (const [id, view] of this.views) {
      const at = project(view.position)
      const inside =
        world.x >= at.x + hitBox.left &&
        world.x <= at.x + hitBox.left + hitBox.width &&
        world.y >= at.y + hitBox.top &&
        world.y <= at.y + hitBox.top + hitBox.height
      const depth = depthOf(view.position)
      if (inside && !isCovered(depth) && (!found || depth > found.depth)) found = { id, depth }
    }
    return found?.id ?? null
  }

  /** 換地圖時清掉所有精靈：怪物 id 每張地圖各自從 1 編起，不能沿用上一張的。 */
  reset() {
    for (const view of this.views.values()) view.sprite.destroy()
    this.views.clear()
  }

  sync(monsters: readonly MonsterSnapshot[], targetId: number | null) {
    const alive = new Set(monsters.map(monster => monster.id))
    for (const [id, view] of this.views) {
      if (alive.has(id)) continue
      view.sprite.destroy()
      this.views.delete(id)
    }
    for (const monster of monsters) {
      const view = this.views.get(monster.id) ?? this.create(monster)
      view.position = { x: monster.x, y: monster.y }
      const at = project(view.position)
      view.sprite.setPosition(at.x, at.y).setDepth(depthOf(view.position))
    }
    this.drawTarget(monsters.find(monster => monster.id === targetId) ?? null)
  }

  private create(monster: MonsterSnapshot): View {
    const look = monsterLooks[monster.kind] ?? defaultMonsterLook
    const sprite = this.scene.add.graphics()
    sprite.fillStyle(palette.monsterShadow, 0.3).fillEllipse(0, 0, look.width, 12)
    sprite.fillStyle(look.body).fillRect(-look.width / 2, -2 - look.height, look.width, look.height)
    sprite.fillStyle(look.eye).fillRect(-7, -look.height + 2, 4, 4).fillRect(3, -look.height + 2, 4, 4)
    if (monster.behaviour === 'aggressive') {
      const roof = -2 - look.height
      sprite.fillStyle(aggressiveMark.horn)
      sprite.fillTriangle(-look.width / 2, roof, -look.width / 2 + 7, roof, -look.width / 2 + 2, roof - 9)
      sprite.fillTriangle(look.width / 2, roof, look.width / 2 - 7, roof, look.width / 2 - 2, roof - 9)
    }
    const view = { sprite, name: monster.name, position: { x: monster.x, y: monster.y } }
    this.views.set(monster.id, view)
    return view
  }

  private drawTarget(monster: MonsterSnapshot | null) {
    this.targetBars.clear()
    this.targetName.setVisible(monster !== null)
    if (!monster) return
    const at = project(monster)
    const top = at.y + hitBox.top - targetBar.gap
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
