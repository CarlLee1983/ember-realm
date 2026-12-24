/** 岩壁圖塊是非同步解碼的：進場與換地點後先蓋住世界，第一批到了才露出來，不會先看到沒有牆的地面。 */
import type Phaser from 'phaser'
import { VIEW } from './iso'
import { colorValue, panelDepth, textColors } from './theme'

export class EnterVeil {
  private readonly cover: Phaser.GameObjects.Rectangle
  private entered = false

  /** onEntered：第一次揭開時呼叫一次。 */
  constructor(scene: Phaser.Scene, private readonly onEntered: () => void) {
    // 蓋住名牌等世界上的文字，底下的操作列照常露出。
    this.cover = scene.add.rectangle(0, 0, VIEW.width, VIEW.height, colorValue(textColors.outline))
      .setOrigin(0).setScrollFactor(0).setDepth(panelDepth - .5)
  }

  get shown() { return this.cover.visible }

  drop() { this.cover.setVisible(true) }

  update(loading: boolean) {
    if (loading || !this.shown) return
    this.cover.setVisible(false)
    if (this.entered) return
    this.entered = true
    this.onEntered()
  }
}
