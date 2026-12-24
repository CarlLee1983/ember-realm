import type Phaser from 'phaser'
import type { GameMap, Tile } from '../core/map'
import { caveFloor, isCave } from '../data/caves'
import { gateFrameArt, gateFrameArtScale } from '../data/gate-frame-art'
import { gateCells } from './cave-zone'
import { depthOf, project } from './iso'

/** 把石磚接洞窟的石門框畫進場景；add 收下每根柱子與它立著的牆格。走道寬度對不上圖的門框不畫。 */
export function drawGateFrames(scene: Phaser.Scene, map: GameMap, mapId: string, tint: number, add: (image: Phaser.GameObjects.Image, cell: Tile) => void) {
  if (!isCave(mapId)) return
  const key = 'props/gate-frame'
  for (const gate of caveFloor(mapId).gates ?? []) {
    const cells = gateCells(map, gate)
    if (cells.length !== gateFrameArt.span) continue
    const texture = scene.textures.get(key)
    const first = cells[0]!, origin = project(first)
    gateFrameArt.pieces[gate.along].forEach((piece, index) => {
      const frame = gate.along + index
      if (!texture.has(frame)) texture.add(frame, 0, piece.u, piece.v, piece.w, piece.h)
      const cell = { x: first.x + piece.dx, y: first.y + piece.dy }
      // 柱子排在自己那一格的牆與角色之後、下一排之前：靠鏡頭那根的柱腳讓正前方的牆頂遮住，只露出上半截。
      const image = scene.add.image(origin.x + piece.x + piece.w / gateFrameArtScale / 2, origin.y + piece.y, key, frame)
        .setOrigin(.5, 0).setScale(1 / gateFrameArtScale).setDepth(depthOf(cell) + .5).setTint(tint)
      add(image, cell)
    })
  }
}
