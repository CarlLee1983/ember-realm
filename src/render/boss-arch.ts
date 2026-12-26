import type Phaser from 'phaser'
import { isWalkable, type GameMap, type Tile } from '../core/map'
import { bossArchArt, bossArchArtScale } from '../data/boss-arch-art'
import { depthOf, project } from './iso'
import { lightPool } from './map-decor'

/** 封印地庫直廊接首領房的石拱門：at 是開口最左的一格，開口往右 width 格。形狀尺寸跟著烘焙結果。 */
export const bossArch = { mapId: 'vault', at: { x: 7, y: 16 }, width: bossArchArt.span } as const

/** 各首領房入口的石拱門配置。 */
export const bossArches: Readonly<Record<string, { readonly at: Tile; readonly width: number }>> = {
  vault: { at: bossArch.at, width: bossArch.width },
  core: { at: { x: 61, y: 16 }, width: bossArchArt.span },
  altar: { at: { x: 61, y: 16 }, width: bossArchArt.span },
  cistern: { at: { x: 53, y: 16 }, width: bossArchArt.span },
}

const archSpec = (mapId: string) => bossArches[mapId]
const piersOf = ({ at, width }: { readonly at: Tile; readonly width: number }) => [at.x - 1, at.x + width]
const lampsOf = ({ at }: { readonly at: Tile }) => bossArchArt.lamps.map(lamp => ({ x: at.x + lamp.x, y: at.y + lamp.y, z: lamp.z }))

/** 這張圖是否立拱門。E2E 情境把封印地庫換成一間石室，那裡沒有這段開口。 */
export const hasBossArch = (mapId: string, map: GameMap) => {
  const spec = archSpec(mapId)
  return !!spec && Array.from({ length: spec.width }, (_, dx) => ({ x: spec.at.x + dx, y: spec.at.y })).every(cell => isWalkable(map, cell))
}

/** 這格牆是否壓在拱腳下面。 */
export const underArch = (mapId: string, x: number, y: number) => {
  const spec = archSpec(mapId)
  return !!spec && y === spec.at.y && piersOf(spec).includes(x)
}

type Add = (image: Phaser.GameObjects.Image, tiles: Tile[]) => void

/** 把拱門切片與兩盞牆燈畫進場景。只有拱腳的切片指到牆格。首領房所在的樓層靠剪影看角色，拱門不淡出、不擋點擊。 */
export function drawBossArch(scene: Phaser.Scene, tint: number, add: Add, mapId = 'vault') {
  const spec = archSpec(mapId)
  if (!spec) return
  const { at: opening } = spec
  const piers = piersOf(spec)
  const lamps = lampsOf(spec)
  const key = 'props/boss-arch'
  const texture = scene.textures.get(key)
  const origin = project(opening)
  bossArchArt.pieces.forEach((piece, index) => {
    const frame = String(index)
    if (!texture.has(frame)) texture.add(frame, 0, piece.u, piece.v, piece.w, piece.h)
    const x = opening.x + piece.dx
    // 深度排在同一欄的牆格與角色之後、下一排之前。
    const image = scene.add.image(origin.x + piece.x + piece.w / bossArchArtScale / 2, origin.y + piece.y, key, frame)
      .setOrigin(.5, 0).setScale(1 / bossArchArtScale).setDepth(depthOf({ x, y: opening.y }) + .5).setTint(tint)
    add(image, piers.includes(x) ? [{ x, y: opening.y }] : [])
  })
  lamps.forEach((lamp, side) => {
    const at = project(lamp), x = piers[side]!
    add(scene.add.image(at.x, at.y - lamp.z, 'props/wall-sconce')
      .setDisplaySize(34, 34).setOrigin(.5, .78).setDepth(depthOf({ x, y: opening.y }) + .6), [])
  })
}

export function paintBossArchLight(ctx: CanvasRenderingContext2D, mapId = 'vault') {
  const spec = archSpec(mapId)
  if (!spec) return
  for (const lamp of lampsOf(spec)) lightPool(ctx, lamp, 120, '#ff8a2b80')
}
