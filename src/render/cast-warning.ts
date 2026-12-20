import Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { Point, Tile } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { enemySpell } from './enemy-spell'
import { reducedFieldMotion } from './field-motion'
import { project, TILE } from './iso'
import { palette } from './theme'

const accents: Readonly<Record<string, number>> = {
  hellfire: 0xffc05c, fire: 0xffb283, wind: 0xa6efdd, ice: 0xace4ff, thunder: 0xffea95,
  venom: 0xc4dc8a, bind: 0xffd8b2, lull: 0xe2baff, hush: 0xb8c0ff, arcane: 0xffabd6,
}

/** 先在地面平面轉向，再壓回菱形的縱橫比，讓斜向吐息的箭尖也對齊路徑。 */
function breathArrow(caster: Point, end: Tile) {
  const dx = end.x - caster.x
  const dy = end.y - caster.y
  const angle = Math.atan2(dx + dy, dx - dy)
  const x = Math.cos(angle)
  const y = Math.sin(angle)
  const aspect = TILE.height / TILE.width
  return (at: Point) => {
    const point = (ahead: number, side: number) => new Phaser.Math.Vector2(
      at.x + ahead * x - side * y,
      at.y + (ahead * y + side * x) * aspect,
    )
    return [point(-5, -9), point(8, 0), point(-5, 9)]
  }
}

function corner(x: number, y: number) {
  const at = project({ x, y })
  return new Phaser.Math.Vector2(at.x, at.y)
}

function rectangle(left: number, top: number, right: number, bottom: number) {
  return [corner(left, top), corner(right, top), corner(right, bottom), corner(left, bottom)]
}

function drawArea(ground: Phaser.GameObjects.Graphics, tiles: readonly Tile[], progress: number, accent: number, breath: boolean) {
  const xs = tiles.map(t => t.x)
  const ys = tiles.map(t => t.y)
  const left = Math.min(...xs) - .5
  const right = Math.max(...xs) + .5
  const top = Math.min(...ys) - .5
  const bottom = Math.max(...ys) + .5
  const outline = (points: Phaser.Math.Vector2[]) => {
    ground.lineStyle(9, 0xff492b, .14 + .08 * progress).strokePoints(points, points.length > 2)
    ground.lineStyle(2, 0xff885b, .75 + .2 * progress).strokePoints(points, points.length > 2)
  }
  const center = { x: (left + right) / 2, y: (top + bottom) / 2 }
  let span = Math.min(right - left, bottom - top)
  let at = project(center)
  ground.fillStyle(palette.castWarning, .14 + .08 * progress)
  if (tiles.length === (right - left) * (bottom - top)) {
    const rim = rectangle(left, top, right, bottom)
    ground.fillPoints(rim, true)
    outline(rim)
  } else {
    // 牆邊、空洞與斜向吐息：連續的一列一起鋪色，只有外露的邊發光。
    const cells = new Set(tiles.map(t => t.x + ',' + t.y))
    const has = (x: number, y: number) => cells.has(x + ',' + y)
    let nearest = Infinity
    for (const { x, y } of tiles) {
      if (!has(x - 1, y)) {
        let end = x
        while (has(end + 1, y)) end++
        ground.fillPoints(rectangle(x - .5, y - .5, end + .5, y + .5), true)
      }
      const [n, e, s, w] = rectangle(x - .5, y - .5, x + .5, y + .5)
      if (!has(x, y - 1)) outline([n, e])
      if (!has(x + 1, y)) outline([e, s])
      if (!has(x, y + 1)) outline([s, w])
      if (!has(x - 1, y)) outline([w, n])
      const distance = Math.hypot(x - center.x, y - center.y)
      if (distance < nearest) {
        nearest = distance
        at = project({ x, y })
      }
    }
    span = 1
  }
  if (breath) return

  // 地面菱形在未壓縮的平面上對角線長為 TILE.width，取其內切圓。
  const radius = span * TILE.width / Math.sqrt(8) * (.88 - .55 * progress)
  const wave = Array.from({ length: 64 }, (_, i) => {
    const angle = i * Math.PI / 32
    return new Phaser.Math.Vector2(at.x + radius * Math.cos(angle), at.y + radius * Math.sin(angle) * TILE.height / TILE.width)
  })
  ground.lineStyle(6, accent, .1 + .08 * progress).strokePoints(wave, true)
  ground.lineStyle(1.5, accent, .5 + .32 * progress).strokePoints(wave, true)
}

/**
 * 怪物範圍施法前搖的地面預警：快照裡施法中的怪物帶著會被波及的格子（casting.tiles），每幀照畫，
 * 結算或取消後 casting 變 null，標記就跟著消失；怪物開始施法的事件（monster-spell-started）只用來累計次數給 E2E。
 */
export class CastWarning {
  private readonly ground: Phaser.GameObjects.Graphics
  private marked: readonly Tile[] = []
  private begun = 0

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(0)
  }

  /** 目前畫著的預警格子，給 E2E 觀察。 */
  get tiles(): readonly Tile[] {
    return this.marked
  }

  /** 到目前為止開始過幾次前搖，給 E2E 觀察（前搖只有幾秒，輪詢可能錯過）。 */
  get started(): number {
    return this.begun
  }

  onEvent(event: GameEvent) {
    if (event.type === 'monster-spell-started') this.begun += 1
  }

  update(monsters: readonly MonsterSnapshot[]) {
    this.ground.clear()
    const marked: Tile[] = []
    for (const monster of monsters) {
      const cast = monster.casting
      if (!cast?.tiles.length) continue
      const progress = reducedFieldMotion() || !cast.castMs ? .5 : 1 - cast.remainingMs / cast.castMs
      const family = enemySpell(monster.kind, cast.name)
      const accent = accents[family ?? 'physical'] ?? 0xffb283
      const arrow = family === 'hellfire'
        ? breathArrow(monster, cast.tiles[cast.tiles.length - 1]) : undefined
      marked.push(...cast.tiles)
      drawArea(this.ground, cast.tiles, progress, accent, !!arrow)
      if (arrow) {
        for (const [i, tile] of cast.tiles.entries()) {
          const at = project(tile)
          const points = arrow(at)
          const heat = Math.max(0, 1 - Math.abs(progress * (cast.tiles.length - 1) - i))
          this.ground.lineStyle(5, 0xff492b, .48 + .24 * heat).strokePoints(points, false)
          this.ground.lineStyle(2, 0xffdf87, .74 + .26 * heat).strokePoints(points, false)
        }
      }
    }
    this.marked = marked
  }
}
