import Phaser from 'phaser'
import type { BossSnapshot } from '../core/bosses'
import { hudLayout, panelDepth, textColors } from './theme'

/** 首領狀態一行字：這張地圖上每個首領「在場」或「N 分鐘後再現」（剩餘分鐘進位），沒有首領的地圖為空字串；多個首領用全形空白隔開。 */
export function bossLineText(bosses: readonly BossSnapshot[], mapId: string): string {
  return bosses
    .filter(boss => boss.mapId === mapId)
    .map(boss => (boss.state === 'available' ? `首領 ${boss.name}：在場` : `首領 ${boss.name}：${Math.ceil(boss.remainingMs / 60_000)} 分鐘後再現`))
    .join('　')
}

/** 畫面上緣正中央的首領狀態列；只顯示目前地圖的首領（其他地圖的不顯示），只讀快照。 */
export class BossLine {
  private readonly text: Phaser.GameObjects.Text

  constructor(scene: Phaser.Scene) {
    const { x, y } = hudLayout.bossLine
    this.text = scene.add
      .text(x, y, '', { ...hudLayout.font, color: textColors.levelUp, stroke: textColors.outline, strokeThickness: 3 })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(panelDepth + 2)
  }

  /** 目前顯示的文字，給 E2E 觀察。 */
  get label(): string {
    return this.text.text
  }

  update(bosses: readonly BossSnapshot[], mapId: string) {
    this.text.setText(bossLineText(bosses, mapId))
  }
}
