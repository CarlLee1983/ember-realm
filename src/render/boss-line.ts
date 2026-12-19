import Phaser from 'phaser'
import type { BossSnapshot } from '../core/bosses'
import type { MonsterSnapshot } from '../core/monsters'
import { el } from './overlay/dom'
import './boss-line.css'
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

  private readonly name = el('strong')
  private readonly meter = el('div', { role: 'meter', 'aria-valuemin': '0' }, el('i'))
  private readonly banner = el('div', { class: 'boss-encounter' }, el('small', {}, '區域首領'), this.name, this.meter)
  private readonly announced = new Set<string>()
  private introUntil = 0
  private lastKind?: string
  private pendingCue = false
  private hp = 0
  activeId?: number

  constructor(scene: Phaser.Scene, private readonly announce: () => boolean) {
    this.banner.hidden = true
    document.getElementById('overlay')!.append(this.banner)
    scene.events.once('shutdown', () => this.banner.remove())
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

  update(bosses: readonly BossSnapshot[], mapId: string, boss: MonsterSnapshot | undefined, now: number) {
    this.text.setText(bossLineText(bosses, mapId)).setVisible(!boss)
    for (const state of bosses) {
      if (state.state === 'respawning') this.announced.delete(state.kind)
    }
    if (!boss) {
      if (this.activeId === undefined) return
      this.activeId = undefined
      this.banner.hidden = true
      return
    }
    if (this.activeId !== boss.id || this.lastKind !== boss.kind) {
      // 在鏡頭邊緣來回走時，恢復血條即可，避免連續奏響號角。
      const intro = !this.announced.has(boss.kind)
      this.activeId = boss.id
      this.lastKind = boss.kind
      this.hp = 0
      this.name.textContent = boss.name
      this.meter.setAttribute('aria-label', boss.name)
      this.meter.setAttribute('aria-valuemax', String(boss.maxHp))
      this.banner.hidden = false
      this.banner.classList.toggle('arriving', intro)
      this.pendingCue = intro
      if (intro) {
        this.announced.add(boss.kind)
        this.introUntil = now + 2150
      }
    }
    // 在巢穴旁讀檔時，背景音檔可能比畫面晚到。只在名號收起前補播。
    if (this.introUntil && now >= this.introUntil) {
      this.banner.classList.remove('arriving')
      this.introUntil = 0
      this.pendingCue = false
    }
    if (this.pendingCue && this.announce()) this.pendingCue = false
    if (this.hp !== boss.hp) {
      this.hp = boss.hp
      this.meter.setAttribute('aria-valuenow', String(boss.hp))
      this.meter.style.setProperty('--life', String(boss.hp / boss.maxHp))
    }
  }
}
