import type Phaser from 'phaser'
import { isWalkable, type GameMap, type Tile } from '../core/map'
import { bossArchArt, bossArchArtScale } from '../data/boss-arch-art'
import { depthOf, project } from './iso'
import { lightPool } from './map-decor'

/** 封印地庫直廊接首領房的石拱門：at 是開口最左的一格，開口往右 width 格。形狀尺寸跟著烘焙結果。 */
export const bossArch = { mapId: 'vault', at: { x: 7, y: 16 }, width: bossArchArt.span } as const

const { at: opening, width } = bossArch
/** 兩座拱腳佔的牆格欄位。 */
const piers = [opening.x - 1, opening.x + width]
const lamps = bossArchArt.lamps.map(lamp => ({ x: opening.x + lamp.x, y: opening.y + lamp.y, z: lamp.z }))

/** 這張圖是否立拱門。E2E 情境把封印地庫換成一間石室，那裡沒有這段開口。 */
export const hasBossArch = (mapId: string, map: GameMap) => mapId === bossArch.mapId &&
  Array.from({ length: width }, (_, dx) => ({ x: opening.x + dx, y: opening.y })).every(cell => isWalkable(map, cell))

/** 這格牆是否壓在拱腳下面。 */
export const underArch = (mapId: string, x: number, y: number) => mapId === bossArch.mapId && y === opening.y && piers.includes(x)

type Add = (image: Phaser.GameObjects.Image, tiles: Tile[], parent?: Phaser.GameObjects.Image) => void

/** 把拱門切片與兩盞牆燈畫進場景。只有拱腳的切片指到牆格：開口上方的石材淡出時跟著角色，點擊一律穿過。 */
export function drawBossArch(scene: Phaser.Scene, tint: number, add: Add) {
  const key = 'props/boss-arch'
  const texture = scene.textures.get(key)
  const origin = project(opening)
  const stones = new Map<number, Phaser.GameObjects.Image>()
  bossArchArt.pieces.forEach((piece, index) => {
    const frame = String(index)
    if (!texture.has(frame)) texture.add(frame, 0, piece.u, piece.v, piece.w, piece.h)
    const x = opening.x + piece.dx
    // 深度排在同一欄的牆格與角色之後、下一排之前；淡出判定把 x 當圖片中心。
    const image = scene.add.image(origin.x + piece.x + piece.w / bossArchArtScale / 2, origin.y + piece.y, key, frame)
      .setOrigin(.5, 0).setScale(1 / bossArchArtScale).setDepth(depthOf({ x, y: opening.y }) + .5).setTint(tint)
    stones.set(x, image)
    add(image, piers.includes(x) ? [{ x, y: opening.y }] : [])
  })
  lamps.forEach((lamp, side) => {
    const at = project(lamp), x = piers[side]!
    add(scene.add.image(at.x, at.y - lamp.z, 'props/wall-sconce')
      .setDisplaySize(34, 34).setOrigin(.5, .78).setDepth(depthOf({ x, y: opening.y }) + .6), [], stones.get(x))
  })
}

export function paintBossArchLight(ctx: CanvasRenderingContext2D) {
  for (const lamp of lamps) lightPool(ctx, lamp, 120, '#ff8a2b80')
}
