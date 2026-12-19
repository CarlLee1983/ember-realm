import type Phaser from 'phaser'
import type { Snapshot } from '../core/game'
import { palette } from './theme'

const width = 26
export const playerBarsHeight = 7

export function barPixels(value: number, max: number) {
  if (value <= 0 || max <= 0) return 0
  return Math.min(width, Math.max(1, Math.round(width * value / max)))
}

/** 名字下的雙槽跟著角色讓出武器空間，只有填色寬度改變時才重畫。 */
export class PlayerBars {
  private hp = -1
  private mp = -1

  constructor(private readonly graphic: Phaser.GameObjects.Graphics) {}

  update(character: Snapshot['character'], tag: Phaser.GameObjects.Text) {
    const g = this.graphic.setVisible(!!character)
    if (!character) return
    g.setPosition(Math.round(tag.x) - width / 2, Math.round(tag.y) + 1).setDepth(tag.depth)
    const hp = barPixels(character.hp, character.derived.hpMax)
    const mp = barPixels(character.mp, character.derived.mpMax)
    if (hp === this.hp && mp === this.mp) return
    this.hp = hp
    this.mp = mp
    g.clear().fillStyle(palette.barBackground).fillRect(-1, 0, width + 2, playerBarsHeight)
    g.fillStyle(0x482222).fillRect(0, 1, width, 2)
    g.fillStyle(0x172842).fillRect(0, 4, width, 2)
    g.fillStyle(palette.hpFill).fillRect(0, 1, hp, 2)
    g.fillStyle(0xff7160).fillRect(0, 1, hp, 1)
    g.fillStyle(palette.mpFill).fillRect(0, 4, mp, 2)
    g.fillStyle(0x78bdff).fillRect(0, 4, mp, 1)
  }
}
