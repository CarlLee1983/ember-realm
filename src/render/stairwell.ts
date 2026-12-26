import type Phaser from 'phaser'
import { terrainAt, type GameMap, type Portal, type Tile } from '../core/map'
import { underground } from './floors'
import { leadsDown } from './portal-door'
import { caveStairwellArt, stairwellArt, stairwellArtScale } from '../data/stairwell-art'
import type { StairwellPiece } from '../data/stairwell-piece'
import { trainingZones } from '../data/zones'
import { depthOf, project } from './iso'

const floors = new Set(trainingZones.filter(zone => zone.id === 'dungeon' || zone.id === 'dead-mine' || zone.id === 'dim-temple' || zone.id === 'sluice' || zone.id === 'tower').flatMap(zone => zone.maps.map(each => each.mapId)))

/** 嵌進牆裡的一座樓口；at 是切換點範圍的左上格。 */
export interface Stairwell {
  readonly kind: keyof typeof stairwellArt
  readonly rows: number
  readonly at: Tile
  readonly to: string
}

/** 地城各層背後靠著兩格實牆的樓口：上樓口一排、下樓口三排。背後沒有牆的出口（1F 南口）照舊畫。 */
export function stairwells(map: GameMap, mapId: string): Stairwell[] {
  if (!floors.has(mapId)) return []
  const groups = new Map<string, Portal[]>()
  for (const portal of map.portals) groups.set(portal.to, [...groups.get(portal.to) ?? [], portal])
  return [...groups].flatMap(([to, portals]) => {
    const kind = portals[0]!.stairsDirection ?? (portals[0]!.stairsDown ? 'down' : 'up')
    const x = Math.min(...portals.map(portal => portal.at.x)), y = Math.min(...portals.map(portal => portal.at.y))
    const rows = kind === 'down' ? 3 : 1
    const fits = portals.length === rows * 2 && portals.every(({ at }) => at.x - x < 2 && at.y - y < rows) &&
      [0, 1].every(dx => {
        const behind = terrainAt(map, { x: x + dx, y: y - 1 })
        return behind === 'building' || (underground.has(mapId) && behind === undefined)
      })
    return fits ? [{ kind, rows, at: { x, y }, to }] : []
  })
}

/** 樓梯顯示與光暈方向優先讀 stairsDirection，缺省沿用既有的 leadsDown 判斷（不更動 portal-door.ts 以保留洞窟烘焙指紋）。 */
export const portalLeadsDown = (mapId: string, portal: Portal) =>
  portal.stairsDirection ? portal.stairsDirection === 'down' : leadsDown(mapId, portal)

/** 切換點由哪一座樓口畫。 */
export const stairwellOf = (sites: readonly Stairwell[], portal: Portal) => sites.find(site => site.to === portal.to)

/** 這格牆是否讓給樓口的門洞。 */
export const behindStairwell = (sites: readonly Stairwell[], x: number, y: number) =>
  sites.some(({ at }) => y === at.y - 1 && (x === at.x || x === at.x + 1))

/** 門洞貼在同一格的牆面上；切換點那一排的石階壓在站上去的角色下面；其餘貼地。 */
export function pieceDepth(at: Tile, { layer, dx, dy }: StairwellPiece) {
  if (layer === 'floor') return -.6
  return depthOf({ x: at.x + dx, y: at.y + dy }) + (dy < 0 ? .1 : -.25)
}

/** 樓層名放在門洞正上方的牆頂。 */
export const stairwellLabelAt = ({ x, y }: Tile) => {
  const face = project({ x: x + .5, y: y - .5 })
  return { x: face.x, y: face.y - 58 }
}

/** 樓口怎麼畫：石面的染色；cave 代表背後是天然岩壁，換用沒有石牆側邊的圖。 */
export interface StairStyle {
  readonly tint: number
  readonly cave?: boolean
}

/** 把一座樓口的切片畫進場景；add 收下每一片，只有門洞的兩片附背後的牆格，讓呼叫端照那面牆處理遮擋。 */
export function drawStairwell(scene: Phaser.Scene, { kind, at }: Stairwell, { tint, cave = false }: StairStyle, add: (image: Phaser.GameObjects.Image, wall: Tile | null) => void) {
  const key = 'props/stairwell-' + kind + (cave ? '-cave' : '')
  const texture = scene.textures.get(key)
  const origin = project(at)
  const art = cave ? caveStairwellArt : stairwellArt
  art[kind].pieces.forEach((piece, index) => {
    const frame = String(index)
    if (!texture.has(frame)) texture.add(frame, 0, piece.u, piece.v, piece.w, piece.h)
    // 淡出判定把 x 當圖片中心。
    const image = scene.add.image(origin.x + piece.x + piece.w / stairwellArtScale / 2, origin.y + piece.y, key, frame)
      .setOrigin(.5, 0).setScale(1 / stairwellArtScale).setDepth(pieceDepth(at, piece)).setTint(tint)
    add(image, piece.layer === 'cell' && piece.dy < 0 ? { x: at.x + piece.dx, y: at.y + piece.dy } : null)
  })
}
