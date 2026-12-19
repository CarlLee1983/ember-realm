import type Phaser from 'phaser'
import type { Point } from '../core/map'
import { reducedFieldMotion } from './field-motion'
import { TILE } from './iso'

const turn = Math.PI * 2
const aspect = TILE.height / TILE.width

function path(ink: Phaser.GameObjects.Graphics, points: Point[]) {
  ink.beginPath().moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) ink.lineTo(points[i].x, points[i].y)
  return ink
}

function lozenge(x: number, y: number, size: number) {
  return [{ x: x - size, y }, { x, y: y - size * aspect }, { x: x + size, y }, { x, y: y + size * aspect }]
}

/** 斷開的銅金嵌線只勾輪廓，讓地表與施法預警仍可辨識。 */
export class BossAura {
  private readonly ink: Phaser.GameObjects.Graphics
  private readonly arcs: Point[][] = []
  private readonly seals: Point[][] = []
  private readonly radius: number
  private frame?: number

  constructor(scene: Phaser.Scene, halfWidth: number) {
    this.ink = scene.add.graphics().setDepth(-.6) // 投影之上，預警與所有角色之下。
    this.radius = Math.min(TILE.width, Math.max(35, halfWidth + 10))
    const sector = turn / 8
    for (let i = 0; i < 8; i++) {
      const angle = i * sector
      const r = this.radius
      this.seals.push(lozenge(r * Math.cos(angle), r * aspect * Math.sin(angle), i % 2 ? 3 : 5))
      for (const inset of [0, 5]) {
        const gap = inset ? .18 : .105
        this.arcs.push(Array.from({ length: 9 }, (_, j) => {
          const a = angle + gap + (sector - 2 * gap) * j / 8
          return { x: (r - inset) * Math.cos(a), y: (r - inset) * aspect * Math.sin(a) }
        }))
      }
    }
  }

  update(at: Point, now: number) {
    const ink = this.ink.setPosition(at.x, at.y)
    const frame = reducedFieldMotion() ? -1 : Math.floor(now / 60)
    if (this.frame === frame) return
    this.frame = frame
    const t = frame * .06
    const pulse = frame < 0 ? 0 : Math.sin(turn * t / 4.8)
    ink.clear()
    for (const [i, arc] of this.arcs.entries()) {
      path(ink, arc)
      if (i % 2 === 0) ink.lineStyle(3, 0x331909, .62).strokePath()
      ink.lineStyle(i % 2 ? 1 : 1.5, 0xdba959, (i % 2 ? .46 : .8) + pulse * .13).strokePath()
    }
    for (const seal of this.seals) {
      path(ink, seal).closePath().fillStyle(0x613110, .88).fillPath()
      ink.lineStyle(1, 0xffcf79, .85 + pulse * .12).strokePath()
    }
    if (frame < 0) return
    for (let i = 0; i < 7; i++) {
      const age = (t / 3.6 + i * .38) % 1
      const a = turn * (i + .25) / 7 + age * .16
      const x = this.radius * Math.cos(a)
      const y = this.radius * aspect * Math.sin(a) - age * 13
      path(ink, lozenge(x, y, 2.2)).closePath().fillStyle(0xc44d27, .82 * Math.sin(Math.PI * age)).fillPath()
    }
  }

  destroy() {
    this.ink.destroy()
  }
}
