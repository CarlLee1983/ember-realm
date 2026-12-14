import Phaser from 'phaser'
import { terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import { BUILDING_HEIGHT, depthOf, project, TILE } from './iso'
import { palette, panelDepth, panelLayout, textColors } from './theme'

type Vec = Phaser.Math.Vector2

const portalLabelGap = 34

export function diamond(center: Point, scale = 1): Vec[] {
  const halfW = (TILE.width / 2) * scale
  const halfH = (TILE.height / 2) * scale
  return [
    new Phaser.Math.Vector2(center.x, center.y - halfH),
    new Phaser.Math.Vector2(center.x + halfW, center.y),
    new Phaser.Math.Vector2(center.x, center.y + halfH),
    new Phaser.Math.Vector2(center.x - halfW, center.y),
  ]
}

/** 一張地圖的靜態畫面：地面、建築方塊、場景切換點（發光的菱形，上方標著通往哪裡）。換地圖時整層丟掉重建。 */
export class MapLayer {
  /** 建築所在的格子，給點擊判定算遮擋。 */
  readonly buildings: Tile[] = []
  private readonly objects: Phaser.GameObjects.GameObject[] = []

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: GameMap,
    /** 切換點目標地圖的名稱。 */
    private readonly nameOfMap: (id: string) => string,
  ) {
    this.drawGround()
    this.drawBuildings()
    this.drawPortals()
  }

  destroy() {
    for (const object of this.objects) object.destroy()
  }

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.objects.push(object)
    return object
  }

  private drawGround() {
    const ground = this.track(this.scene.add.graphics().setDepth(-1))
    const { map } = this
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const shape = diamond(project({ x, y }))
        ground.fillStyle(palette.ground[terrainAt(map, { x, y }) ?? 'grass'])
        ground.fillPoints(shape, true)
        ground.lineStyle(1, palette.gridLine, 0.12)
        ground.strokePoints(shape, true)
      }
    }
  }

  private drawBuildings() {
    const { map } = this
    const [top, right, bottom, left] = diamond({ x: 0, y: 0 }) as [Vec, Vec, Vec, Vec]
    const lift = (v: Vec) => new Phaser.Math.Vector2(v.x, v.y - BUILDING_HEIGHT)
    const roof = [lift(top), lift(right), lift(bottom), lift(left)]
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (terrainAt(map, { x, y }) !== 'building') continue
        this.buildings.push({ x, y })
        const block = this.track(this.scene.add.graphics().setDepth(depthOf({ x, y })))
        block.fillStyle(palette.buildingLeftWall).fillPoints([left, bottom, lift(bottom), lift(left)], true)
        block.fillStyle(palette.buildingRightWall).fillPoints([bottom, right, lift(right), lift(bottom)], true)
        block.fillStyle(palette.buildingRoof).fillPoints(roof, true)
        block.lineStyle(1, palette.buildingOutline, 0.25).strokePoints(roof, true)
        const at = project({ x, y })
        block.setPosition(at.x, at.y)
      }
    }
  }

  private drawPortals() {
    for (const portal of this.map.portals) {
      const at = project(portal.at)
      const glow = this.track(this.scene.add.graphics().setDepth(-0.5))
      glow.fillStyle(palette.portalGlow, 0.55).fillPoints(diamond(at), true)
      glow.fillStyle(palette.portalCore, 0.8).fillPoints(diamond(at, 0.45), true)
      glow.lineStyle(2, palette.portalGlow).strokePoints(diamond(at, 0.8), true)
      this.track(
        this.scene.add
          .text(at.x, at.y - portalLabelGap, `→ ${this.nameOfMap(portal.to)}`, { ...panelLayout.labelFont, color: textColors.levelUp, stroke: textColors.outline, strokeThickness: 3 })
          .setOrigin(0.5, 1)
          .setDepth(panelDepth - 1),
      )
    }
  }
}
