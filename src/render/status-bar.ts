import Phaser from 'phaser'
import type { StatusSnapshot } from '../core/status'
import { statusLabels } from './overlay/labels'
import { hudLayout, panelDepth, statusColors, textColors } from './theme'

/** 一枚狀態圖示的文字：護盾列剩餘吸收量，其餘列種類與剩餘秒數（進位，到期前一直顯示至少 1 秒）。 */
export function chipText({ kind, strength, remainingMs }: StatusSnapshot): string {
  const seconds = Math.ceil(remainingMs / 1000)
  return kind === 'shield' ? `${statusLabels[kind]} ${strength} ${seconds}秒` : `${statusLabels[kind]} ${seconds}秒`
}

/**
 * 底部面板上緣的狀態圖示列：玩家身上每種狀態一枚（種類、剩餘秒數，護盾另帶剩餘吸收量），底色依狀態類別。
 * 用文字而不用圖：狀態不是道具或技能，沒有對應的 CC0 圖塊，避免引進第二個美術來源。
 */
export class StatusBar {
  private readonly backgrounds: Phaser.GameObjects.Graphics
  private readonly labels: Phaser.GameObjects.Text[] = []
  private shown: readonly string[] = []

  constructor(private readonly scene: Phaser.Scene) {
    this.backgrounds = scene.add.graphics().setScrollFactor(0).setDepth(panelDepth + 1)
  }

  /** 目前顯示的每枚圖示的文字，給 E2E 觀察。 */
  get chips(): readonly string[] {
    return this.shown
  }

  update(statuses: readonly StatusSnapshot[]) {
    const { statusRow, font } = hudLayout
    this.backgrounds.clear()
    this.shown = statuses.map(chipText)
    while (this.labels.length < statuses.length) {
      this.labels.push(this.scene.add.text(0, 0, '', { ...font, color: textColors.body }).setScrollFactor(0).setDepth(panelDepth + 2))
    }
    let x = statusRow.x
    this.labels.forEach((label, index) => {
      const status = statuses[index]
      label.setVisible(status !== undefined)
      if (!status) return
      label.setText(this.shown[index] ?? '').setPosition(x + statusRow.padding, statusRow.y + (statusRow.height - label.height) / 2)
      const width = label.width + statusRow.padding * 2
      this.backgrounds.fillStyle(statusColors[status.kind]).fillRect(x, statusRow.y, width, statusRow.height)
      x += width + statusRow.gap
    })
  }
}
