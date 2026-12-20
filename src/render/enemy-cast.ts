import type Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { Point, Tile } from '../core/map'
import type { BattleFx } from './battle-fx'
import { enemyArt, enemySpellDetails, type EnemyElement } from './enemy-spell'
import { reducedFieldMotion } from './field-motion'
import { flightSpellTexture } from './flight-spell'
import { releaseMs } from './frame-clock'
import { project } from './iso'
import { drakeScale, houndScale } from './monster-size'
import { flightMs } from './projectile'

const flights: Partial<Record<EnemyElement, string>> = {
  fire: 'fireball', ice: 'frostbind', wind: 'rift-breath', thunder: 'thunder', venom: 'venom', arcane: 'arcane',
}

export interface Jet {
  monsterId: number
  offset: Point
  tip: Point
}

// 六格原畫的火舌從寬度的 5.5% 延伸到 94.5%。長度依瞄準方向投影，寬度以一格為限。
export function paintJet(scene: Phaser.Scene, image: Phaser.GameObjects.Image, jet: Jet, caster: Point, progress: number) {
  const feet = project(caster)
  const x = feet.x + jet.offset.x, y = feet.y + jet.offset.y
  const dx = jet.tip.x - x, dy = jet.tip.y - y
  const length = Math.hypot(dx, dy) / .89
  const reach = Math.min(1, .15 + progress * 1.3)
  const width = Math.min(78, length * .76) * (.45 + .55 * reach)
  image.setTexture(flightSpellTexture(scene, 'hellfire', Math.floor(progress * 6)))
    .setOrigin(.055, .5).setPosition(x, y).setRotation(Math.atan2(dy, dx))
    .setScale(length * reach / image.width, width / image.width).setAlpha(Math.min(1, (1 - progress) * 4))
}

/** 餘燼、受擊與音效共用格序。減少動態時整條火道同時燃起。 */
export function lineContactMs(step: number, length: number, reduced = reducedFieldMotion()) {
  return releaseMs + (reduced ? flightMs : Math.round(flightMs * step / length))
}

/** 火道錨定在張口格的嘴尖。每格餘燼依原預警順序燃起，不再追著離開火道的人。 */
function hellfire(fx: BattleFx, monsterId: number, source: Point, tiles: readonly Tile[], reduced: boolean) {
  const end = tiles.at(-1)
  if (!end) return
  if (!reduced) {
    const to = project(end)
    const offset = { x: (to.x > source.x ? 29.5 : -29.5) * houndScale, y: -37 * houndScale }
    const mouth = { x: source.x + offset.x, y: source.y + offset.y }
    fx.play('hellfire', mouth, 1, flightMs, {
      spell: 'hellfire', delay: releaseMs, jet: { monsterId, offset, tip: { x: to.x, y: to.y - 9 } },
    })
  }
  for (const [i, tile] of tiles.entries()) {
    const at = project(tile)
    const delay = lineContactMs(i + 1, tiles.length, reduced)
    fx.play(enemyArt('fire'), { x: at.x, y: at.y - 11 }, reduced ? 37 : 48, 385, { delay, rise: reduced ? 0 : 6 })
  }
}

/** 以怪物出招當下的事件為準，一招一次。只有單體法術有彈道，範圍技不對每名受擊者補射。 */
export function enemyCast(fx: BattleFx, event: Extract<GameEvent, { type: 'monster-spell' }>, monster: Point & { kind: string }) {
  const details = enemySpellDetails(monster.kind, event.name)
  if (!details?.family || details.family === 'physical') return false
  const { family, skill } = details
  const source = project(monster)
  const center = project(event.center)
  const reduced = reducedFieldMotion()
  if (family === 'hellfire') {
    hellfire(fx, event.monsterId, source, event.tiles ?? [], reduced)
    return true
  }
  if (monster.kind === 'rift-drake' && !reduced) {
    const to = { x: center.x, y: center.y - 8 }
    const mouth = { x: source.x + (center.x > source.x ? 34 : -34) * drakeScale, y: source.y - 27 * drakeScale }
    const angle = Math.atan2(to.y - mouth.y, to.x - mouth.x)
    fx.play('rift-breath', mouth, 102, flightMs, { spell: 'rift-breath', delay: releaseMs, to, angle })
    return true
  }
  const damaging = skill.effect.kind === 'magic-damage'
  const area = skill.shape && skill.shape.kind !== 'single'
  const to = { x: center.x, y: center.y - (area ? 12 : 20) }
  const spell = flights[family]
  if (!reduced && !area && damaging && spell) {
    const from = fx.chest(source, event.monsterId)
    fx.play('flight/enemy-' + family, from, 88, flightMs, {
      spell, delay: releaseMs, to, angle: Math.atan2(to.y - from.y, to.x - from.x), alpha: 1,
    })
  }
  fx.play(enemyArt(family), to, area ? 110 : 66, 420, {
    delay: releaseMs + (damaging ? flightMs : 0), rise: reduced ? 0 : 5, alpha: .93,
  })
  return true
}
