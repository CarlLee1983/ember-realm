import Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import { isWalkable, type GameMap, type Point, type Tile } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { castGlow, paintCastGround, type CastFamily } from './cast-ground'
import { enemySpell } from './enemy-spell'
import { reducedFieldMotion } from './field-motion'
import { project, TILE } from './iso'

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

/** 痕跡圖一世界像素畫成幾個圖素。 */
const density = 2
let serial = 0

function bounds(tiles: readonly Tile[]) {
  const xs = tiles.map(t => t.x)
  const ys = tiles.map(t => t.y)
  return { left: Math.min(...xs) - .5, right: Math.max(...xs) + .5, top: Math.min(...ys) - .5, bottom: Math.max(...ys) + .5 }
}

/** 離範圍正中央最近的受擊格。 */
function middle(tiles: readonly Tile[]) {
  const { left, right, top, bottom } = bounds(tiles)
  const away = (t: Tile) => Math.hypot(t.x - (left + right) / 2, t.y - (top + bottom) / 2)
  return tiles.reduce((best, tile) => away(tile) < away(best) ? tile : best)
}

function layMark(scene: Phaser.Scene, tiles: readonly Tile[], map: GameMap, family: CastFamily) {
  const { left, right, top, bottom } = bounds(tiles)
  const across = TILE.width / 2, down = TILE.height / 2
  const span = right - left + bottom - top
  const surface = scene.textures.createCanvas('cast-ground-' + ++serial, span * across * density, span * down * density)!
  const ctx = surface.getContext()
  ctx.setTransform(across * density, down * density, -across * density, down * density,
    (bottom - left) * across * density, -(left + top) * down * density)
  paintCastGround(ctx, tiles, tiles.filter(tile => isWalkable(map, tile)), middle(tiles), family)
  surface.refresh()
  const mark = scene.add.image((left - bottom) * across, (left + top) * down, surface.key)
    .setOrigin(0, 0).setScale(1 / density).setDepth(-.1)
  mark.once('destroy', () => scene.textures.remove(surface.key))
  return mark
}

function drawCountdown(ground: Phaser.GameObjects.Graphics, tiles: readonly Tile[], progress: number, color: number) {
  const { left, right, top, bottom } = bounds(tiles)
  const whole = tiles.length === (right - left) * (bottom - top)
  const at = project(whole ? { x: (left + right) / 2, y: (top + bottom) / 2 } : middle(tiles))
  const span = whole ? Math.min(right - left, bottom - top) : 1
  // 地面菱形在未壓縮的平面上對角線長為 TILE.width，取其內切圓。
  const radius = span * TILE.width / Math.sqrt(8) * (.88 - .55 * progress)
  const wave = Array.from({ length: 64 }, (_, i) => {
    const angle = i * Math.PI / 32
    return new Phaser.Math.Vector2(at.x + radius * Math.cos(angle), at.y + radius * Math.sin(angle) * TILE.height / TILE.width)
  })
  ground.lineStyle(6, color, .1 + .08 * progress).strokePoints(wave, true)
  ground.lineStyle(1.5, color, .5 + .32 * progress).strokePoints(wave, true)
}

/**
 * 怪物範圍施法前搖的地面預警：快照裡施法中的怪物帶著會被波及的格子（casting.tiles），
 * 開始時依法術屬性畫一張地面痕跡，結算或取消後 casting 變 null，標記就跟著消失；怪物開始施法的事件（monster-spell-started）只用來累計次數給 E2E。
 */
export class CastWarning {
  private readonly ground: Phaser.GameObjects.Graphics
  private marked: readonly Tile[] = []
  private begun = 0
  private readonly marks = new Map<string, Phaser.GameObjects.Image>()

  constructor(private readonly scene: Phaser.Scene) {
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

  update(monsters: readonly MonsterSnapshot[], map: GameMap) {
    this.ground.clear()
    const marked: Tile[] = []
    const casting = new Set<string>()
    for (const monster of monsters) {
      const cast = monster.casting
      if (!cast?.tiles.length) continue
      const progress = reducedFieldMotion() || !cast.castMs ? .5 : 1 - cast.remainingMs / cast.castMs
      const family = enemySpell(monster.kind, cast.name) ?? 'physical'
      const key = [monster.id, cast.name, ...cast.tiles.map(t => t.x + ',' + t.y)].join(' ')
      casting.add(key)
      const mark = this.marks.get(key) ?? layMark(this.scene, cast.tiles, map, family)
      this.marks.set(key, mark)
      mark.setAlpha(.7 + .3 * progress)
      const arrow = family === 'hellfire'
        ? breathArrow(monster, cast.tiles[cast.tiles.length - 1]) : undefined
      marked.push(...cast.tiles)
      if (!arrow) drawCountdown(this.ground, cast.tiles, progress, castGlow(family))
      else {
        for (const [i, tile] of cast.tiles.entries()) {
          const at = project(tile)
          const points = arrow(at)
          const heat = Math.max(0, 1 - Math.abs(progress * (cast.tiles.length - 1) - i))
          this.ground.lineStyle(5, 0xff492b, .48 + .24 * heat).strokePoints(points, false)
          this.ground.lineStyle(2, 0xffdf87, .74 + .26 * heat).strokePoints(points, false)
        }
      }
    }
    for (const [key, mark] of this.marks) {
      if (casting.has(key)) continue
      mark.destroy()
      this.marks.delete(key)
    }
    this.marked = marked
  }
}
