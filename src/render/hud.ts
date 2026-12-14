import Phaser from 'phaser'
import { expToNextLevel, type CharacterSnapshot } from '../core/character'
import { palette, panelDepth, hudLayout, textColors } from './theme'

/** 底部面板的動態內容：HP/MP 條、經驗條與百分比、訊息欄。區塊外框由場景畫。 */
export class Hud {
  private readonly bars: Phaser.GameObjects.Graphics
  private readonly hpText: Phaser.GameObjects.Text
  private readonly mpText: Phaser.GameObjects.Text
  private readonly expText: Phaser.GameObjects.Text
  private readonly levelText: Phaser.GameObjects.Text
  private readonly logText: Phaser.GameObjects.Text
  private readonly log: string[] = []

  constructor(scene: Phaser.Scene) {
    const { font, messages } = hudLayout
    const text = (x: number, y: number, color: string = textColors.body) =>
      scene.add.text(x, y, '', { ...font, color }).setScrollFactor(0).setDepth(panelDepth + 2)
    this.bars = scene.add.graphics().setScrollFactor(0).setDepth(panelDepth + 1)
    this.hpText = text(hudLayout.hp.x + 4, hudLayout.hp.y)
    this.mpText = text(hudLayout.mp.x + 4, hudLayout.mp.y)
    this.expText = text(hudLayout.expText.x, hudLayout.expText.y)
    this.levelText = text(hudLayout.level.x, hudLayout.level.y)
    this.logText = scene.add
      .text(messages.x, messages.y, '', { ...font, color: textColors.body, wordWrap: { width: messages.wrapWidth }, lineSpacing: messages.lineHeight - 11 })
      .setScrollFactor(0)
      .setDepth(panelDepth + 2)
  }

  /** 目前顯示在訊息欄的訊息，由舊到新。 */
  get messages(): readonly string[] {
    return this.log.slice(-hudLayout.messages.lines)
  }

  addMessage(message: string) {
    this.log.push(message)
    this.logText.setText(this.messages.join('\n'))
  }

  update(character: CharacterSnapshot | null) {
    this.bars.clear()
    if (!character) return
    const { hp, mp, exp, level, derived } = character
    this.drawBar(hudLayout.hp, hp / derived.hpMax, palette.hpFill)
    this.drawBar(hudLayout.mp, mp / derived.mpMax, palette.mpFill)
    const needed = expToNextLevel(level)
    this.drawBar(hudLayout.exp, needed === null ? 1 : exp / needed, palette.expFill)
    this.hpText.setText(`HP ${hp} / ${derived.hpMax}`)
    this.mpText.setText(`MP ${mp} / ${derived.mpMax}`)
    this.expText.setText(needed === null ? '已達上限' : `${exp} / ${needed}（${((exp / needed) * 100).toFixed(1)}%）`)
    this.levelText.setText(`Lv ${level}`)
  }

  private drawBar(bar: { x: number; y: number; width: number }, ratio: number, fill: number) {
    const { barHeight } = hudLayout
    this.bars.fillStyle(palette.barBackground).fillRect(bar.x, bar.y, bar.width, barHeight)
    this.bars.fillStyle(fill).fillRect(bar.x, bar.y, bar.width * Math.min(1, Math.max(0, ratio)), barHeight)
  }
}
