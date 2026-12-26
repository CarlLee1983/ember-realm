/** 地圖層裡只有天然洞窟才畫的東西；岩壁與地面貼圖本身在 `cave.ts`。 */
import type Phaser from 'phaser'
import type { GameMap, Tile } from '../core/map'
import { caveFloor, caveScale, type CaveId } from '../data/caves'
import { brickBacking } from './brick-edge'
import { CaveGround, braziersOf, contactShadow, deepPattern, groundTiles, paintCaveGround, showGround } from './cave'
import { isoMatrix } from './cave-rock'
import { caveZone, isMixedFloor } from './cave-zone'
import { floorGrade, gradedTexture } from './graded-texture'
import type { View } from './ground-pieces'
import { depthOf, project, TILE } from './iso'
import { groundBounds } from './map-decor'

/** 一塊地面畫布的範圍（相對整張地圖的外接矩形）與像素數。 */
type Area = Readonly<{ offset: number; offsetY: number; width: number; height: number; pixelWidth: number; pixelHeight: number }>

/** 洞窟的地面隨鏡頭分塊繪製與釋放。paint 照範圍開一張畫布並畫好，回傳時還停在世界座標。 */
export function streamCaveGround(scene: Phaser.Scene, map: GameMap, paint: (area: Area) => CanvasRenderingContext2D) {
  const { left, top } = groundBounds(map)
  const canvasFor = (view: View) => {
    const width = view.right - view.left, height = view.bottom - view.top
    const ctx = paint({ offset: view.left - left, offsetY: view.top - top, width, height, pixelWidth: width * caveScale, pixelHeight: height * caveScale })
    ctx.restore()
    return ctx.canvas
  }
  return new CaveGround(groundTiles(map), view => showGround(scene, canvasFor(view), view), canvasFor)
}

/** 混用樓層只在洞窟那一區蓋上洞窟地面，石磚區靠交界的實心格墊暗岩。ctx 在世界座標。 */
export function paintCavePart(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, map: GameMap, id: CaveId, view: View) {
  const inCave = caveZone(map, id)
  // 地圖外也要分區，格數和岩壁形狀延伸的一樣。
  const pad = 8
  const cells: Tile[] = [], backing: Tile[] = []
  for (let y = -pad; y < map.height + pad; y++) for (let x = -pad; x < map.width + pad; x++) {
    const at = project({ x, y })
    if (at.x + TILE.width / 2 <= view.left || at.x - TILE.width / 2 >= view.right || at.y + TILE.height / 2 <= view.top || at.y - TILE.height / 2 >= view.bottom) continue
    if (inCave(x, y)) cells.push({ x, y })
    else if (brickBacking(map, inCave, x, y)) backing.push({ x, y })
  }
  const inCells = (list: readonly Tile[], paint: () => void) => {
    if (!list.length) return
    ctx.save()
    ctx.beginPath()
    ctx.save()
    ctx.transform(...isoMatrix)
    for (const { x, y } of list) ctx.rect(x * 32, y * 32, 32, 32)
    ctx.restore()
    ctx.clip()
    paint()
    ctx.restore()
  }
  inCells(cells, () => paintCaveGround(scene, ctx, map, id, view))
  inCells(backing, () => {
    ctx.fillStyle = deepPattern(scene, ctx, id)
    ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top)
  })
}

/** 火盆貼著牆腳，深度往前半格，兩側的岩石才不會蓋掉它。 */
export const caveBraziers = (scene: Phaser.Scene, id: CaveId) => braziersOf(id).map(({ at, depth }) =>
  scene.add.image(at.x, at.y, 'props/watch-fire').setDisplaySize(38, 38).setOrigin(.5, .84).setDepth(depth + .5))

/** 洞窟裡的大型物件：腳落在佔格的菱形上，染成場景的色調，腳下有接觸陰影。混用樓層的原圖太鮮豔，改用降過飽和的副本。 */
export function standOnCave(scene: Phaser.Scene, id: CaveId, path: string, center: Tile, size: number) {
  const at = project(center)
  const width = TILE.width * size
  const graded = isMixedFloor(id)
  const image = scene.add.image(at.x, at.y, graded ? gradedTexture(scene, path, floorGrade(id)) : path)
    .setDisplaySize(width, width).setOrigin(.5, .74).setDepth(depthOf(center))
  if (!graded) image.setTint(caveFloor(id).tint)
  return {
    shadow: scene.add.image(at.x, at.y, contactShadow(scene)).setDisplaySize(width * 1.24, width * .62).setDepth(-.9),
    image,
  }
}
