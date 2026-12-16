import Phaser from 'phaser'
import { terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import { artSizes, blockFloors, terrainArt } from '../data/art'
import { variantFor } from './art'
import { depthOf, project, TILE } from './iso'
import { palette, panelDepth, panelLayout, textColors } from './theme'

type Vec = Phaser.Math.Vector2

const portalLabelGap = 34
/** 地面畫布紋理的流水號，換地圖時各自一個鍵。 */
let groundCounter = 0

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

/** 一張地圖的靜態畫面：地面（烤成一張圖）、建築方塊、場景切換點（發光的菱形，上方標著通往哪裡）。換地圖時整層丟掉重建。 */
export class MapLayer {
  /** 建築所在的格子，給點擊判定算遮擋。 */
  readonly buildings: Tile[] = []
  private readonly objects: Phaser.GameObjects.GameObject[] = []
  private groundKey = ''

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
    this.scene.textures.remove(this.groundKey)
  }

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.objects.push(object)
    return object
  }

  /** 地面整張烤進一個畫布紋理，之後只畫一張圖；建築與廢牆格底下也鋪地面（草或灰燼），方塊之間不會露出背景。 */
  private drawGround() {
    const { map, scene } = this
    const key = `ground-${groundCounter++}`
    const left = project({ x: 0, y: map.height - 1 }).x - TILE.width / 2
    const top = project({ x: 0, y: 0 }).y - TILE.height / 2
    const canvas = scene.textures.createCanvas(key, (map.width + map.height) * (TILE.width / 2), (map.width + map.height) * (TILE.height / 2))
    if (!canvas) throw new Error(`地面紋理鍵重複：${key}`)
    this.groundKey = key
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const terrain = terrainAt(map, { x, y }) ?? 'grass'
        const path = variantFor(terrainArt[blockFloors[terrain] ?? terrain], { x, y })
        const at = project({ x, y })
        canvas.draw(at.x - TILE.width / 2 - left, at.y - TILE.height / 2 - top, scene.textures.get(path).getSourceImage() as HTMLImageElement, false)
      }
    }
    canvas.refresh()
    this.track(scene.add.image(left, top, key).setOrigin(0, 0).setDepth(-1))
  }

  private drawBuildings() {
    const { map } = this
    const { block } = artSizes
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const terrain = terrainAt(map, { x, y })
        if (terrain === undefined || blockFloors[terrain] === undefined) continue
        this.buildings.push({ x, y })
        const at = project({ x, y })
        this.track(this.scene.add.image(at.x, at.y, variantFor(terrainArt[terrain], { x, y })).setOrigin(0.5, block.baseCenterY / block.height).setDepth(depthOf({ x, y })))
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
