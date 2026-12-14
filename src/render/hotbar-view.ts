import Phaser from 'phaser'
import { hotbarSize, type HotbarSlotSnapshot } from '../core/hotbar'
import { hudLayout, palette, panelDepth, rarityColors, textColors } from './theme'

/** 格子上的簡稱：名稱的前兩個字（佔位用的圖示）。 */
const shortName = (name: string) => [...name].slice(0, 2).join('')

interface SlotTexts {
  readonly key: Phaser.GameObjects.Text
  readonly label: Phaser.GameObjects.Text
  readonly count: Phaser.GameObjects.Text
}

/** 底部面板的快捷欄：每格顯示數字鍵、簡稱、冷卻遮罩與剩餘秒數、道具數量。外框由場景畫。 */
export class HotbarView {
  private readonly graphics: Phaser.GameObjects.Graphics
  private readonly slots: readonly SlotTexts[]

  constructor(scene: Phaser.Scene) {
    const { font, hotbar } = hudLayout
    this.graphics = scene.add.graphics().setScrollFactor(0).setDepth(panelDepth + 1)
    const text = (x: number, y: number, size: string = font.fontSize, color: string = textColors.body) =>
      scene.add.text(x, y, '', { ...font, fontSize: size, color }).setScrollFactor(0).setDepth(panelDepth + 2)
    this.slots = Array.from({ length: hotbarSize }, (_, index) => {
      const x = hotbar.x + index * hotbar.slotWidth
      return {
        key: text(x + 3, hotbar.y + 2, hotbar.keyFontSize, palette.panelLabel).setText(String(index + 1)),
        label: text(x + 3, hotbar.y + 17),
        count: text(x + hotbar.slotWidth - 3, hotbar.y + hotbar.slotHeight - 3, hotbar.countFontSize).setOrigin(1, 1),
      }
    })
  }

  update(slots: readonly HotbarSlotSnapshot[]) {
    const { hotbar } = hudLayout
    this.graphics.clear()
    slots.forEach((slot, index) => {
      const x = hotbar.x + index * hotbar.slotWidth
      this.graphics.fillStyle(palette.hotbarSlot).fillRect(x, hotbar.y, hotbar.slotWidth, hotbar.slotHeight)
      this.graphics.lineStyle(1, palette.hotbarSlotBorder).strokeRect(x + 0.5, hotbar.y + 0.5, hotbar.slotWidth - 1, hotbar.slotHeight - 1)
      const texts = this.slots[index]
      if (!texts) return
      if (slot?.kind === 'skill') {
        const { name, cooldownMs, cooldownRemainingMs } = slot.skill
        if (cooldownRemainingMs > 0) {
          const shade = hotbar.slotHeight * (cooldownRemainingMs / cooldownMs)
          this.graphics.fillStyle(palette.cooldownShade, 0.6).fillRect(x + 1, hotbar.y + hotbar.slotHeight - shade, hotbar.slotWidth - 2, shade - 1)
        }
        texts.label.setText(cooldownRemainingMs > 0 ? String(Math.ceil(cooldownRemainingMs / 1000)) : shortName(name)).setColor(textColors.body)
        texts.count.setText('')
      } else if (slot?.kind === 'item') {
        const empty = slot.quantity === 0
        texts.label.setText(shortName(slot.item.name)).setColor(empty ? hotbar.dimColor : rarityColors[slot.item.rarity])
        texts.count.setText(String(slot.quantity)).setColor(empty ? hotbar.dimColor : textColors.body)
      } else {
        texts.label.setText('')
        texts.count.setText('')
      }
    })
  }
}
