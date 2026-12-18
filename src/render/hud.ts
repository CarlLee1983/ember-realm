import { announce } from './overlay/forge-hud'
import Phaser from 'phaser'
import { expToNextLevel, type CharacterSnapshot } from '../core/character'
import type { InventorySnapshot } from '../core/inventory'
import { carryReadout } from './item-labels'
import type { Message } from './messages'
import type { DeathGrade } from '../data/death'
import { deathGradeLabels } from './overlay/labels'
import { deathGradeColors, goldColor, loadColors, palette, panelDepth, hudLayout, textColors } from './theme'

/** 底部面板的動態內容：HP/MP 條、經驗條與百分比、金幣、訊息欄。區塊外框由場景畫。 */
export class Hud {
  private readonly bars: Phaser.GameObjects.Graphics
  private readonly hpText: Phaser.GameObjects.Text
  private readonly mpText: Phaser.GameObjects.Text
  private readonly expText: Phaser.GameObjects.Text
  private readonly levelText: Phaser.GameObjects.Text
  private readonly goldText: Phaser.GameObjects.Text
  private readonly loadText: Phaser.GameObjects.Text
  private readonly satietyText: Phaser.GameObjects.Text
  private readonly gradeText: Phaser.GameObjects.Text
  /** 訊息欄每一行各用一個文字物件，才能各自上色。 */
  private readonly lines: Phaser.GameObjects.Text[]
  private readonly log: Message[] = []

  constructor(scene: Phaser.Scene) {
    const { font, messages } = hudLayout
    const text = (x: number, y: number, color: string = textColors.body) =>
      scene.add.text(x, y, '', { ...font, color }).setScrollFactor(0).setDepth(panelDepth + 2)
    this.bars = scene.add.graphics().setScrollFactor(0).setDepth(panelDepth + 1)
    this.hpText = text(hudLayout.hp.x + 4, hudLayout.hp.y)
    this.mpText = text(hudLayout.mp.x + 4, hudLayout.mp.y)
    this.expText = text(hudLayout.expText.x, hudLayout.expText.y)
    this.levelText = text(hudLayout.level.x, hudLayout.level.y)
    this.goldText = text(hudLayout.gold.x, hudLayout.gold.y, goldColor)
    this.loadText = text(hudLayout.load.x, hudLayout.load.y)
    this.satietyText = text(hudLayout.satiety.x, hudLayout.satiety.y)
    this.gradeText = text(hudLayout.grade.x, hudLayout.grade.y)
    this.lines = Array.from({ length: messages.lines }, () =>
      scene.add
        .text(messages.x, messages.y, '', { ...font, color: textColors.body, wordWrap: { width: messages.wrapWidth } })
        .setScrollFactor(0)
        .setDepth(panelDepth + 2),
    )
  }

  /** 目前顯示在訊息欄的訊息，由舊到新。 */
  get messages(): readonly string[] {
    return this.visible().map(message => message.text)
  }

  /** HP 條上的文字，給 E2E 觀察。 */
  get hpLabel(): string {
    return this.hpText.text
  }

  /** 負重與飽食度的文字與顏色，給 E2E 觀察。 */
  get loadReport(): { text: string; color: string } {
    return { text: this.loadText.text, color: String(this.loadText.style.color) }
  }

  get satietyReport(): { text: string; color: string } {
    return { text: this.satietyText.text, color: String(this.satietyText.style.color) }
  }

  /** 目前位置的死亡分級標示，給 E2E 觀察。 */
  get gradeLabel(): string {
    return this.gradeText.text
  }

  addMessage(message: Message) {
    this.log.push(message)
    announce(message.text, message.color)
    const { messages } = hudLayout
    let y = messages.y
    this.lines.forEach((line, index) => {
      const shown = this.visible()[index]
      line.setText(shown?.text ?? '').setColor(shown?.color ?? textColors.body).setY(y)
      y += shown ? messages.lineHeight * line.getWrappedText().length : 0
    })
  }

  /** shield 是護盾還能吸收的量：以最大 HP 為尺度疊在血條上，數字接在 HP 後面。 */
  update(character: CharacterSnapshot | null, inventory: InventorySnapshot, shield: number, grade: DeathGrade) {
    this.bars.clear()
    this.gradeText.setText(character ? deathGradeLabels[grade] : '').setColor(deathGradeColors[grade])
    if (!character) return
    const { hp, mp, exp, level, derived } = character
    this.drawBar(hudLayout.hp, hp / derived.hpMax, palette.hpFill)
    if (shield > 0) this.drawShield(shield / derived.hpMax)
    this.drawBar(hudLayout.mp, mp / derived.mpMax, palette.mpFill)
    const needed = expToNextLevel(level)
    this.drawBar(hudLayout.exp, needed === null ? 1 : exp / needed, palette.expFill)
    this.hpText.setText(`HP ${hp} / ${derived.hpMax}${shield > 0 ? `（護盾 ${shield}）` : ''}`)
    this.mpText.setText(`MP ${mp} / ${derived.mpMax}`)
    this.expText.setText(needed === null ? '已達上限' : `${exp} / ${needed}（${((exp / needed) * 100).toFixed(1)}%）`)
    this.levelText.setText(`Lv ${level}`)
    this.goldText.setText(`金幣 ${inventory.gold}`)
    this.satietyText.setText(`飽食 ${Math.floor((character.satiety / character.satietyMax) * 100)}%`).setColor(character.satietyLow ? textColors.levelUp : textColors.body)
    const carry = carryReadout(inventory)
    this.loadText.setText(`負重 ${carry.percent} · 剩 ${carry.remaining}`).setColor(loadColors[inventory.load])
  }

  private visible(): readonly Message[] {
    return this.log.slice(-hudLayout.messages.lines)
  }

  private drawShield(ratio: number) {
    const { hp, shieldHeight } = hudLayout
    this.bars.fillStyle(palette.shieldFill).fillRect(hp.x, hp.y, hp.width * Math.min(1, Math.max(0, ratio)), shieldHeight)
  }

  private drawBar(bar: { x: number; y: number; width: number }, ratio: number, fill: number) {
    const { barHeight } = hudLayout
    this.bars.fillStyle(palette.barBackground).fillRect(bar.x, bar.y, bar.width, barHeight)
    this.bars.fillStyle(fill).fillRect(bar.x, bar.y, bar.width * Math.min(1, Math.max(0, ratio)), barHeight)
  }
}
