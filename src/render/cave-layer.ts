/** 地圖層裡只有天然洞窟才畫的東西；岩壁與地面貼圖本身在 `cave.ts`。 */
import type Phaser from 'phaser'
import type { GameMap, Tile } from '../core/map'
import { caveFloors, caveScale, type CaveId } from '../data/caves'
import { CaveGround, braziersOf, contactShadow, groundTiles, showGround } from './cave'
import { depthOf, project, TILE } from './iso'
import { groundBounds } from './map-decor'

/** 一塊地面畫布的範圍（相對整張地圖的外接矩形）與像素數。 */
type Area = Readonly<{ offset: number; offsetY: number; width: number; height: number; pixelWidth: number; pixelHeight: number }>

/** 洞窟的地面隨鏡頭分塊繪製與釋放。paint 照範圍開一張畫布並畫好，回傳時還停在世界座標。 */
export function streamCaveGround(scene: Phaser.Scene, map: GameMap, paint: (area: Area) => CanvasRenderingContext2D) {
  const { left, top } = groundBounds(map)
  return new CaveGround(groundTiles(map), view => {
    const width = view.right - view.left, height = view.bottom - view.top
    const ctx = paint({ offset: view.left - left, offsetY: view.top - top, width, height, pixelWidth: width * caveScale, pixelHeight: height * caveScale })
    ctx.restore()
    return showGround(scene, ctx.canvas, view)
  })
}

/** 火盆貼著牆腳，深度往前半格，兩側的岩石才不會蓋掉它。 */
export const caveBraziers = (scene: Phaser.Scene, id: CaveId) => braziersOf(id).map(({ at, depth }) =>
  scene.add.image(at.x, at.y, 'props/watch-fire').setDisplaySize(38, 38).setOrigin(.5, .84).setDepth(depth + .5))

/** 洞窟裡的大型物件：腳落在佔格的菱形上，染成場景的色調，腳下有接觸陰影。 */
export function standOnCave(scene: Phaser.Scene, id: CaveId, path: string, center: Tile, size: number) {
  const at = project(center)
  const width = TILE.width * size
  return {
    shadow: scene.add.image(at.x, at.y, contactShadow(scene)).setDisplaySize(width * 1.24, width * .62).setDepth(-.9),
    image: scene.add.image(at.x, at.y, path).setDisplaySize(width, width).setOrigin(.5, .74).setTint(caveFloors[id].tint).setDepth(depthOf(center)),
  }
}
