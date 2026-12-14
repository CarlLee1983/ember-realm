import Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { Game, Snapshot } from '../core/game'
import type { GameMap, Point, Tile } from '../core/map'
import { isNotable } from '../core/items'
import { bindMuteKey } from './audio/mute-key'
import { SoundPlayer, type AudioReport } from './audio/sound-player'
import { floatText } from './floating-text'
import { GroundItemViews } from './ground-item-views'
import { bindHotbarKeys } from './hotbar-keys'
import { HotbarView } from './hotbar-view'
import { Hud } from './hud'
import { BUILDING_HEIGHT, buildingCovers, depthOf, PANEL_HEIGHT, project, TILE, unproject, VIEW } from './iso'
import { MapLayer } from './map-layer'
import { describeDeathLoss, describeEvent } from './messages'
import { MonsterViews } from './monster-views'
import { NpcViews } from './npc-views'
import { rejectMessages } from './overlay/labels'
import { goldColor, palette, panelDepth, panelLayout, rarityColors, textColors } from './theme'

/** 一幀最多推進的時間，避免分頁切回來時一次跳很遠。 */
const maxFrameMs = 100
/** 浮動文字出現的位置離腳下的高度（像素）。 */
const floatHeight = 18

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Graphics
  private monsters!: MonsterViews
  private npcs!: NpcViews
  private groundItems!: GroundItemViews
  private hud!: Hud
  private hotbar!: HotbarView
  private audio!: SoundPlayer
  /** 目前畫著的地圖：地面、建築、切換點。換地圖時重建。 */
  private layer!: MapLayer
  private mapId = ''

  constructor(private readonly sim: Game) {
    super('world')
  }

  create() {
    this.audio = new SoundPlayer(this)
    bindMuteKey(this.sim)
    this.drawPlayer()
    this.monsters = new MonsterViews(this)
    this.groundItems = new GroundItemViews(this)
    this.drawPanel()
    this.hud = new Hud(this)
    this.hotbar = new HotbarView(this)
    bindHotbarKeys(this.sim, reason => this.hud.addMessage({ text: rejectMessages[reason], color: textColors.damageTaken }))
    this.showMap(this.sim.snapshot().mapId)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0 || pointer.y >= panelLayout.top) return
      const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
      const covered = (depth: number) => this.isBuildingInFront(world, depth)
      const monsterId = this.monsters.monsterAt(world, covered)
      if (monsterId !== null) {
        this.sim.dispatch({ type: 'attack', monsterId })
        return
      }
      const npcId = this.npcs.npcAt(world, covered)
      if (npcId !== null) {
        this.sim.dispatch({ type: 'interact', npcId })
        return
      }
      const groundItemId = this.groundItems.itemAt(world, covered)
      this.sim.dispatch(groundItemId === null ? { type: 'move', to: unproject(world) } : { type: 'pick-up', groundItemId })
    })
  }

  update(_time: number, delta: number) {
    this.sim.advance(Math.min(delta, maxFrameMs))
    const snapshot = this.sim.snapshot()
    this.audio.setMuted(snapshot.muted)
    for (const event of this.sim.drainEvents()) this.show(event, snapshot)
    if (snapshot.mapId !== this.mapId) this.showMap(snapshot.mapId)
    const { player } = snapshot
    const at = project(player)
    this.player.setPosition(at.x, at.y).setDepth(depthOf(player))
    this.monsters.sync(snapshot.monsters, player.target)
    this.groundItems.sync(snapshot.groundItems)
    this.hud.update(snapshot.character, snapshot.inventory)
    this.hotbar.update(snapshot.hotbar)
    this.cameras.main.setScroll(Math.round(at.x - VIEW.width / 2), Math.round(at.y - panelLayout.top / 2))
  }

  /** 畫面目前畫的是哪張地圖，給 E2E 觀察場景切換後畫面確實重畫。 */
  drawnMapId(): string {
    return this.mapId
  }

  /** 訊息欄目前的訊息，給 E2E 觀察。 */
  messages(): readonly string[] {
    return this.hud.messages
  }

  /** 音效與背景音樂的播放狀況，給 E2E 觀察。 */
  audioReport(): AudioReport {
    return this.audio.report()
  }

  /** 把一個核心事件變成訊息欄文字、浮動文字與音效。 */
  private show(event: GameEvent, snapshot: Snapshot) {
    this.audio.play(event)
    const message = describeEvent(event, id => this.monsters.nameOf(id))
    if (message) this.hud.addMessage(message)
    for (const line of describeDeathLoss(event)) this.hud.addMessage(line)
    const depth = panelDepth - 1
    if (event.type === 'level-up') {
      floatText(this, this.above(snapshot.player), '升級！', textColors.levelUp, depth)
    } else if (event.type === 'loot-dropped' && event.loot.kind === 'item' && isNotable(event.loot.rarity)) {
      floatText(this, this.above(event), event.loot.name, rarityColors[event.loot.rarity], depth)
    } else if (event.type === 'picked-up' && event.loot.kind === 'gold') {
      floatText(this, this.above(snapshot.player), `+${event.loot.amount}`, goldColor, depth)
    } else if (event.type === 'attack') {
      const toPlayer = event.target.kind === 'player'
      const at = toPlayer ? snapshot.player : this.monsters.positionOf(event.target.id)
      if (!at) return
      const text = event.hit ? String(event.damage) : '未命中'
      const color = !event.hit ? textColors.miss : toPlayer ? textColors.damageTaken : textColors.damageDealt
      floatText(this, this.above(at), text, color, depth)
    }
  }

  /** 點擊位置被畫在深度 depth 之前的建築蓋住。 */
  private isBuildingInFront(world: Point, depth: number): boolean {
    return this.layer.buildings.some(building => depthOf(building) > depth && buildingCovers(building, world))
  }

  private above(tile: Point): Point {
    const at = project(tile)
    return { x: at.x, y: at.y - floatHeight }
  }

  /** 格子在瀏覽器視窗中的位置（像素），給 E2E 點擊用。 */
  clientPointOf(tile: Tile): Point {
    return this.clientPointOfWorld(project(tile))
  }

  /** 地上掉落物在瀏覽器視窗中的位置（像素），給 E2E 點擊用；已經不在地上時回傳 null。 */
  clientPointOfGroundItem(id: number): Point | null {
    const world = this.groundItems.pointOf(id)
    return world && this.clientPointOfWorld(world)
  }

  private clientPointOfWorld(world: Point): Point {
    const camera = this.cameras.main
    const rect = this.game.canvas.getBoundingClientRect()
    const scale = rect.width / VIEW.width
    return {
      x: rect.left + (world.x - camera.scrollX) * scale,
      y: rect.top + (world.y - camera.scrollY) * scale,
    }
  }

  private drawPlayer() {
    this.player = this.add.graphics()
    this.player.fillStyle(palette.playerShadow, 0.3).fillEllipse(0, 0, 20, 10)
    this.player.fillStyle(palette.playerBody).fillRect(-5, -22, 10, 18)
    this.player.fillStyle(palette.playerHead).fillRect(-4, -30, 8, 8)
  }

  private drawPanel() {
    const { top, padding, labelOffset, labelFont, blocks } = panelLayout
    const blockHeight = PANEL_HEIGHT - padding * 2
    const panel = this.add.graphics().setScrollFactor(0).setDepth(panelDepth)
    panel.fillStyle(palette.panelBackground).fillRect(0, top, VIEW.width, PANEL_HEIGHT)
    panel.lineStyle(2, palette.panelBorder).strokeRect(1, top + 1, VIEW.width - 2, PANEL_HEIGHT - 2)
    for (const { label, x, width } of blocks) {
      panel.fillStyle(palette.panelBlockBackground).fillRect(x, top + padding, width, blockHeight)
      panel.lineStyle(1, palette.panelBlockBorder).strokeRect(x, top + padding, width, blockHeight)
      this.add
        .text(x + labelOffset.x, top + labelOffset.y, label, { ...labelFont, color: palette.panelLabel })
        .setScrollFactor(0)
        .setDepth(panelDepth + 1)
    }
  }

  /** 換到 mapId 這張地圖：重畫地面與建築、NPC，清掉上一張地圖的怪物精靈，鏡頭範圍改成新地圖的大小。 */
  private showMap(mapId: string) {
    const { maps } = this.sim.world
    const map = maps[mapId]
    if (!map) throw new Error(`世界沒有這張地圖：${mapId}`)
    this.mapId = mapId
    this.layer?.destroy()
    this.npcs?.destroy()
    this.layer = new MapLayer(this, map, id => maps[id]?.name ?? id)
    this.npcs = new NpcViews(this, this.sim.snapshot().npcs)
    this.monsters.reset()
    this.setUpCamera(map)
  }

  private setUpCamera({ width, height }: GameMap) {
    const left = project({ x: 0, y: height - 1 }).x - TILE.width / 2
    const right = project({ x: width - 1, y: 0 }).x + TILE.width / 2
    const top = project({ x: 0, y: 0 }).y - TILE.height / 2 - BUILDING_HEIGHT
    const bottom = project({ x: width - 1, y: height - 1 }).y + TILE.height / 2
    this.cameras.main.setBounds(left, top, right - left, bottom - top + PANEL_HEIGHT)
  }
}
