import type Phaser from 'phaser'
import { doorwaysOf, terrainAt, type Point, type Tile } from '../core/map'
import type { World } from '../core/world'
import { gateArt, gateArtScale } from '../data/gate-art'
import { depthOf, project } from './iso'

export interface SettlementGate {
  /** 據點地圖的 id。 */
  readonly id: string
  readonly style: keyof typeof gateArt
  /** 開口的格子沿哪個軸排開。 */
  readonly along: 'x' | 'y'
  /** 兩根柱腳連線的中點（當地座標，可能落在格與格之間）。 */
  readonly center: Point
  /** 兩根柱腳相距幾格。 */
  readonly steps: number
}

/** 圖上兩根柱腳的間距（格）。 */
const artSteps = 3

/** 港口掛木樑漁網，其餘據點是石塔拱門。 */
const styles: Readonly<Record<string, SettlementGate['style']>> = { port: 'harbour' }

/** 站在 at 的人是否在 foot 那根柱子的正後方（畫面上同一直欄、且在柱高以內）。 */
export function hides(foot: Tile, at: Tile) {
  const behind = foot.x + foot.y - at.x - at.y
  return Math.abs(foot.x - foot.y - at.x + at.y) <= 1 && behind > 0 && behind <= 10
}

/** 據點通往戶外的每個出入口立一座門。柱腳會落水時（窄堤頭）往內退到兩側都是陸地的那一排。 */
export function planGates(world: World): readonly SettlementGate[] {
  const outdoors = world.outdoors ?? {}
  return Object.keys(outdoors).flatMap(id => {
    const map = world.maps[id]
    if (!map.settlement) return []
    return doorwaysOf(map.portals.filter(portal => outdoors[portal.to])).map(group => {
      const cells = group.map(portal => portal.at)
      const along = cells.every(at => at.y === cells[0].y) ? 'x' as const : 'y' as const
      const across = along === 'x' ? 'y' : 'x'
      const run = cells.map(at => at[along]).sort((a, b) => a - b)
      const middle = (run[0] + run[run.length - 1]) / 2
      const steps = Math.min(run.length + 1, artSteps + 1)
      const inward = cells[0][across] < (across === 'x' ? map.width : map.height) / 2 ? 1 : -1
      const at = (run: number, line: number): Point => along === 'x' ? { x: run, y: line } : { x: line, y: run }
      let line = cells[0][across]
      const feet = () => [-steps / 2, steps / 2].map(offset => at(Math.round(middle + offset), line))
      while (feet().some(foot => terrainAt(map, foot) === 'water')) line += inward
      // 居民站定不走，柱子擋住誰就會一直淡出：往據點外退到沒有人被擋。
      while (feet().some(foot => map.npcs.some(npc => hides(foot, npc.at)))) line -= inward
      return { id, style: styles[id] ?? 'stone', along, center: at(middle, line), steps }
    })
  })
}

/**
 * 一座門分成左柱、拱、右柱三片，各排在自己的深度、整座一起淡出；center 是世界座標。
 * add 收下每一片、它立著的格子與整座門的群組，拱懸在半空不立在任何一格。
 */
export function drawGate(scene: Phaser.Scene, gate: SettlementGate, add: (image: Phaser.GameObjects.Image, cells: Tile[], group: SettlementGate) => void) {
  const { style, along, center, steps } = gate
  const key = 'props/gate-' + style
  const texture = scene.textures.get(key)
  const { u, anchor, parts } = gateArt[style][along]
  const scale = steps / artSteps / gateArtScale
  const foot = project(center)
  parts.forEach(([x, y, w, h], index) => {
    const side = index - 1
    const frame = `${along}${index}`
    if (!texture.has(frame)) texture.add(frame, 0, u + x, y, w, h)
    // x 走向靠鏡頭的是右柱，y 走向是左柱。
    const toward = (along === 'x' ? side : -side) * steps / 2
    const stand = along === 'x' ? { x: center.x + toward, y: center.y } : { x: center.x, y: center.y + toward }
    const image = scene.add.image(foot.x + (x + w / 2 - anchor.x) * scale, foot.y + (y - anchor.y) * scale, key, frame)
      .setOrigin(.5, 0).setScale(scale).setDepth(depthOf(stand) + .5)
    add(image, side ? [{ x: Math.round(stand.x), y: Math.round(stand.y) }] : [], gate)
  })
}
