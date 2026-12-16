import Phaser from 'phaser'
import { hotbarPageSize, type HotbarSlotSnapshot } from '../core/hotbar'
import type { AmmoDisplay } from './ammo-display'
import { itemIcon, skillIcon } from './art'
import { colorValue, hudLayout, palette, panelDepth, rarityColors, textColors } from './theme'

interface SlotParts {
  readonly key: Phaser.GameObjects.Text
  readonly icon: Phaser.GameObjects.Image
  readonly cooldown: Phaser.GameObjects.Text
  readonly count: Phaser.GameObjects.Text
}

/** 底部面板的快捷欄：每格顯示數字鍵、圖示、冷卻遮罩與剩餘秒數、道具數量；道具格的外框依稀有度上色。外框由場景畫。 */
export class HotbarView {
  private readonly frames: Phaser.GameObjects.Graphics
  private readonly shades: Phaser.GameObjects.Graphics
  private readonly slots: readonly SlotParts[]
  private readonly ammo: Phaser.GameObjects.Text
  private hovered: number | null = null

  constructor(scene: Phaser.Scene) {
    const { font, hotbar } = hudLayout
    this.frames = scene.add.graphics().setScrollFactor(0).setDepth(panelDepth + 1)
    this.shades = scene.add.graphics().setScrollFactor(0).setDepth(panelDepth + 3)
    const text = (x: number, y: number, size: string = font.fontSize, color: string = textColors.body) =>
      scene.add.text(x, y, '', { ...font, fontSize: size, color }).setScrollFactor(0).setDepth(panelDepth + 4)
    this.ammo = text(hudLayout.ammo.x, hudLayout.ammo.y).setOrigin(1, 0)
    this.slots = Array.from({ length: hotbarPageSize }, (_, index) => {
      const x = hotbar.x + index * hotbar.slotWidth
      scene.add
        .zone(x, hotbar.y, hotbar.slotWidth, hotbar.slotHeight)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(panelDepth + 5)
        .setInteractive()
        .on('pointerover', () => (this.hovered = index))
        .on('pointerout', () => {
          if (this.hovered === index) this.hovered = null
        })
      const icon = scene.add.image(x + hotbar.iconOffset.x, hotbar.y + hotbar.iconOffset.y, '__DEFAULT').setOrigin(0, 0)
      return {
        key: text(x + 3, hotbar.y + 2, hotbar.keyFontSize, palette.panelLabel).setText(String(index + 1)),
        icon: icon.setScrollFactor(0).setDepth(panelDepth + 2).setVisible(false),
        cooldown: text(x + hotbar.slotWidth / 2, hotbar.y + hotbar.iconOffset.y + 16).setOrigin(0.5, 0.5),
        count: text(x + hotbar.slotWidth - 2, hotbar.y + hotbar.slotHeight - 2, hotbar.countFontSize).setOrigin(1, 1),
      }
    })
  }

  /** 滑鼠停在哪一格（從 0 起算）；沒有停在快捷欄上為 null。範圍預覽用。 */
  get hoveredSlot(): number | null {
    return this.hovered
  }

  /** 第 index 格中心在畫面（內部解析度）上的座標，給 E2E 把滑鼠移上去。 */
  slotCenter(index: number): { x: number; y: number } {
    const { hotbar } = hudLayout
    return { x: hotbar.x + index * hotbar.slotWidth + hotbar.slotWidth / 2, y: hotbar.y + hotbar.slotHeight / 2 }
  }

  /** 箭數小字目前的內容與顏色，給 E2E 觀察；沒顯示為 null。 */
  get ammoReport(): { text: string; warn: boolean } | null {
    return this.ammo.visible ? { text: this.ammo.text, warn: this.ammo.style.color === textColors.ammoWarn } : null
  }

  update(slots: readonly HotbarSlotSnapshot[], ammo: AmmoDisplay | null) {
    const { hotbar } = hudLayout
    this.ammo.setVisible(ammo !== null).setText(ammo?.text ?? '').setColor(ammo?.warn ? textColors.ammoWarn : textColors.body)
    this.frames.clear()
    this.shades.clear()
    slots.forEach((slot, index) => {
      const x = hotbar.x + index * hotbar.slotWidth
      const parts = this.slots[index]
      if (!parts) return
      const border = slot?.kind === 'item' ? colorValue(rarityColors[slot.item.rarity]) : palette.hotbarSlotBorder
      this.frames.fillStyle(palette.hotbarSlot).fillRect(x, hotbar.y, hotbar.slotWidth, hotbar.slotHeight)
      this.frames.lineStyle(1, border).strokeRect(x + 0.5, hotbar.y + 0.5, hotbar.slotWidth - 1, hotbar.slotHeight - 1)
      parts.cooldown.setText('')
      parts.count.setText('')
      parts.icon.setVisible(slot !== null).setAlpha(1)
      if (slot?.kind === 'skill') {
        const { id, cooldownMs, cooldownRemainingMs } = slot.skill
        parts.icon.setTexture(skillIcon(id))
        if (cooldownRemainingMs > 0) {
          const shade = hotbar.slotHeight * (cooldownRemainingMs / cooldownMs)
          this.shades.fillStyle(palette.cooldownShade, 0.6).fillRect(x + 1, hotbar.y + hotbar.slotHeight - shade, hotbar.slotWidth - 2, shade - 1)
          parts.cooldown.setText(String(Math.ceil(cooldownRemainingMs / 1000)))
        }
      } else if (slot?.kind === 'item') {
        const empty = slot.quantity === 0
        parts.icon.setTexture(itemIcon(slot.item.id)).setAlpha(empty ? 0.35 : 1)
        parts.count.setText(String(slot.quantity)).setColor(empty ? hotbar.dimColor : textColors.body)
      }
    })
  }
}
