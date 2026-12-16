import Phaser from 'phaser'
import type { Actor, GameEvent } from '../core/events'
import type { Game, Snapshot } from '../core/game'
import { enhancedName } from '../core/items'
import type { GameMap, Point, Tile } from '../core/map'
import { playerArt } from '../data/art'
import { ActorSprite, type Pose } from './actor-sprite'
import { ammoDisplay } from './ammo-display'
import { artPaths, loadArt, missingArt, monsterIcon } from './art'
import { BossLine } from './boss-line'
import { companionTargeting } from './companion-targeting'
import { bindMuteKey } from './audio/mute-key'
import { CastWarning } from './cast-warning'
import { SoundPlayer, type AudioReport } from './audio/sound-player'
import { floatText } from './floating-text'
import { GroundItemViews } from './ground-item-views'
import { bindHotbarKeys } from './hotbar-keys'
import { hotbarPages } from './hotbar-page'
import { HotbarView } from './hotbar-view'
import { Hud } from './hud'
import { BUILDING_HEIGHT, buildingCovers, depthOf, PANEL_HEIGHT, project, TILE, unproject, VIEW } from './iso'
import { MapLayer } from './map-layer'
import { describeDeathLoss, describeEvent } from './messages'
import { MonsterViews } from './monster-views'
import { epicDrop, notableDrop, goldPickup } from './notable'
import { NpcViews } from './npc-views'
import { rejectMessages } from './overlay/labels'
import { flyProjectile, type Flight } from './projectile'
import { SkillPreview } from './skill-preview'
import { goldColor, palette, panelDepth, panelLayout, rarityColors, reputationColors, textColors } from './theme'

/** 給 E2E 觀察：美術是否都載入，以及玩家與怪物此刻的姿勢。 */
export interface ArtReport {
  readonly total: number
  readonly missing: readonly string[]
  readonly playerPose: Pose
  /** 玩家目前畫的圖（紋理鍵）：平常是玩家圖，有形態時換成形態借用的怪物圖塊。 */
  readonly playerTexture: string
  readonly monsterPoses: Readonly<Record<number, Pose>>
}

/** 給 E2E 觀察：底部面板的動態內容（Phaser 畫的，DOM 看不到）與畫面自己畫的動畫、預覽。 */
export interface HudReport {
  /** HP 條上的文字（含護盾）。 */
  readonly hp: string
  /** 玩家頭上名字標籤的文字與顏色。 */
  readonly nameTag: { readonly text: string; readonly color: string }
  /** 目前所在位置的死亡分級標示（安全區、一般區、危險區）。 */
  readonly grade: string
  /** 底部面板的負重與飽食度文字與顏色。 */
  readonly load: { readonly text: string; readonly color: string }
  readonly satiety: { readonly text: string; readonly color: string }
  /** 快捷欄目前頁（從 0 起算）、標題列的頁碼文字，以及被形態封鎖的格子（整個快捷欄的格號，兩頁都算）。 */
  readonly hotbar: { readonly page: number; readonly label: string; readonly blocked: readonly number[] }
  /** 怪物頭上的烙痕層數（怪物 id 對層數）；沒有烙痕的怪物不列。 */
  readonly brands: Readonly<Record<number, number>>
  /** 快捷欄旁的箭數小字；手上武器不吃彈藥時為 null。 */
  readonly ammo: { readonly text: string; readonly warn: boolean } | null
  /** 到目前為止畫過幾次飛行動畫。 */
  readonly flights: Readonly<Record<Flight, number>>
  /** 範圍預覽目前會打到的怪物 id。 */
  readonly preview: readonly number[]
  /** 到目前為止冒過的浮動文字（傷害、強化結果、掉寶名稱……），由舊到新。 */
  readonly floats: readonly string[]
  /** 畫面上緣的首領狀態一行字；目前地圖沒有首領時為空字串。 */
  readonly boss: string
  /** 怪物範圍施法的地面預警：目前畫著的格子（結算後清空）與到目前為止開始過幾次前搖。 */
  readonly warning: { readonly tiles: readonly Tile[]; readonly started: number }
}

/** 一幀最多推進的時間，避免分頁切回來時一次跳很遠。 */
const maxFrameMs = 100
/** 浮動文字出現的位置離腳下的高度（像素）。 */
const floatHeight = 18
/** HudReport 最多留幾則浮動文字（只給 E2E 看，不讓它無限增長）。 */
const maxFloatLog = 50
/** 玩家名字標籤離腳下的高度（像素）。 */
const playerNameGap = 40
/** 飛行動畫的起點與終點離腳下的高度（像素）：大約在身體中段。 */
const flightHeight = 14

export class WorldScene extends Phaser.Scene {
  private player!: ActorSprite
  private nameTag!: Phaser.GameObjects.Text
  private monsters!: MonsterViews
  private npcs!: NpcViews
  private groundItems!: GroundItemViews
  private hud!: Hud
  private hotbar!: HotbarView
  private preview!: SkillPreview
  private bossLine!: BossLine
  private castWarning!: CastWarning
  private readonly flights: Record<Flight, number> = { arrow: 0, spell: 0 }
  private audio!: SoundPlayer
  /** 到目前為止冒過的浮動文字，由舊到新。 */
  private readonly floated: string[] = []
  /** 目前畫著的地圖：地面、建築、切換點。換地圖時重建。 */
  private layer!: MapLayer
  private mapId = ''
  /** 最近一幀的時間（毫秒），姿勢動畫與事件觸發的出手共用。 */
  private now = 0

  /** onReady 在美術載完、場景建好之後呼叫一次；E2E 的觀察入口等到那時才出現。 */
  constructor(
    private readonly sim: Game,
    private readonly onReady: () => void,
  ) {
    super('world')
  }

  preload() {
    loadArt(this)
  }

  create() {
    this.audio = new SoundPlayer(this)
    bindMuteKey(this.sim)
    this.player = new ActorSprite(this, playerArt)
    this.nameTag = this.add.text(0, 0, '', { ...panelLayout.labelFont, color: textColors.body, stroke: textColors.outline, strokeThickness: 3 }).setOrigin(0.5, 1)
    this.monsters = new MonsterViews(this)
    this.groundItems = new GroundItemViews(this)
    this.drawPanel()
    this.hud = new Hud(this)
    this.hotbar = new HotbarView(this)
    this.preview = new SkillPreview(this)
    this.bossLine = new BossLine(this)
    this.castWarning = new CastWarning(this)
    bindHotbarKeys(this.sim, reason => this.hud.addMessage({ text: rejectMessages[reason], color: textColors.damageTaken }))
    this.showMap(this.sim.snapshot().mapId)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0 || pointer.y >= panelLayout.top) return
      const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
      const covered = (depth: number) => this.isBuildingInFront(world, depth)
      const monsterId = this.monsters.monsterAt(world, covered)
      const picking = companionTargeting.pending()
      if (picking !== null) {
        if (monsterId === null) return
        companionTargeting.cancel()
        const result = this.sim.dispatch({ type: 'companion-command', companionId: picking, order: { kind: 'attack', monsterId } })
        if (!result.ok) this.hud.addMessage({ text: rejectMessages[result.reason], color: textColors.damageTaken })
        return
      }
      if (monsterId !== null) {
        const result = this.sim.dispatch({ type: 'attack', monsterId })
        if (!result.ok) this.hud.addMessage({ text: rejectMessages[result.reason], color: textColors.damageTaken })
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
    this.onReady()
  }

  update(time: number, delta: number) {
    this.now = time
    this.sim.advance(Math.min(delta, maxFrameMs))
    const snapshot = this.sim.snapshot()
    this.audio.setMuted(snapshot.muted)
    for (const event of this.sim.drainEvents()) this.show(event, snapshot)
    if (snapshot.mapId !== this.mapId) this.showMap(snapshot.mapId)
    const { player } = snapshot
    const at = project(player)
    this.player.setTexture(snapshot.form ? monsterIcon(snapshot.form.art) : playerArt)
    this.player.update(time, at, depthOf(player))
    this.updateNameTag(snapshot, at)
    this.monsters.sync(snapshot.monsters, player.target, time)
    this.groundItems.sync(snapshot.groundItems)
    this.hud.update(snapshot.character, snapshot.inventory, snapshot.shield, snapshot.deathGrade)
    this.hotbar.update(snapshot.hotbar, ammoDisplay(snapshot.inventory, this.sim.weaponTypes))
    this.bossLine.update(snapshot.bosses, snapshot.mapId)
    this.castWarning.update(snapshot.monsters)
    this.preview.update(this.hoveredShape(snapshot), this.sim.world.maps[this.mapId] ?? null, player, snapshot.monsters, player.target)
    this.cameras.main.setScroll(Math.round(at.x - VIEW.width / 2), Math.round(at.y - panelLayout.top / 2))
  }

  /** 玩家頭上的名字標籤：顏色依聲望級（配色在主題檔）。 */
  private updateNameTag({ character, player }: Snapshot, at: Point) {
    this.nameTag
      .setText(character?.name ?? '')
      .setColor(character ? reputationColors[character.reputationTier] : textColors.body)
      .setPosition(at.x, at.y - playerNameGap)
      .setDepth(depthOf(player) + 1)
  }

  /** 畫面目前畫的是哪張地圖，給 E2E 觀察場景切換後畫面確實重畫。 */
  drawnMapId(): string {
    return this.mapId
  }

  /** 訊息欄目前的訊息，給 E2E 觀察。 */
  messages(): readonly string[] {
    return this.hud.messages
  }

  /** 底部面板與動畫的狀況，給 E2E 觀察。 */
  hudReport(): HudReport {
    const { hotbar } = this.sim.snapshot()
    const blocked = hotbar.flatMap((slot, index) => (slot?.kind === 'skill' && slot.formBlocked ? [index] : []))
    return { hotbar: { page: hotbarPages.current(), label: this.hotbar.pageReport, blocked }, brands: this.monsters.brands(), hp: this.hud.hpLabel, nameTag: { text: this.nameTag.text, color: String(this.nameTag.style.color) }, grade: this.hud.gradeLabel, load: this.hud.loadReport, satiety: this.hud.satietyReport, ammo: this.hotbar.ammoReport, flights: { ...this.flights }, preview: this.preview.affected, floats: [...this.floated], boss: this.bossLine.label, warning: { tiles: this.castWarning.tiles, started: this.castWarning.started } }
  }

  /** 快捷欄第 index 格（從 0 起算）中心在瀏覽器視窗中的位置（像素），給 E2E 把滑鼠移上去。 */
  clientPointOfHotbarSlot(index: number): Point {
    const rect = this.game.canvas.getBoundingClientRect()
    const scale = rect.width / VIEW.width
    const { x, y } = this.hotbar.slotCenter(index)
    return { x: rect.left + x * scale, y: rect.top + y * scale }
  }

  /** 音效與背景音樂的播放狀況，給 E2E 觀察。 */
  audioReport(): AudioReport {
    return this.audio.report()
  }

  /** 美術載入與姿勢狀況，給 E2E 觀察。 */
  artReport(): ArtReport {
    const missing = missingArt(this)
    return { total: artPaths.length, missing, playerPose: this.player.pose(this.now), playerTexture: this.player.texture, monsterPoses: this.monsters.poses(this.now) }
  }

  /** 把一個核心事件變成訊息欄文字、浮動文字與音效。 */
  private show(event: GameEvent, snapshot: Snapshot) {
    this.audio.play(event)
    this.castWarning.onEvent(event)
    const message = describeEvent(event, id => this.monsters.nameOf(id))
    if (message) this.hud.addMessage(message)
    for (const line of describeDeathLoss(event)) this.hud.addMessage(line)
    const drop = notableDrop(event)
    const gold = goldPickup(event)
    if (event.type === 'level-up') {
      this.float(this.above(snapshot.player), '升級！', textColors.levelUp)
    } else if (event.type === 'loot-dropped' && drop) {
      this.float(this.above(event), epicDrop(event) ? `★ ${enhancedName(drop)} ★` : enhancedName(drop), rarityColors[drop.rarity])
    } else if (event.type === 'enhanced') {
      const success = event.result === 'success'
      this.float(this.above(snapshot.player), success ? `強化成功 +${event.after}` : '毀損！', success ? textColors.enhanceSuccess : textColors.damageTaken)
    } else if (gold) {
      this.float(this.above(snapshot.player), `+${gold.amount}`, goldColor)
    } else if (event.type === 'counter-struck') {
      const at = this.monsters.positionOf(event.monsterId)
      if (at) this.float(this.above(at), `反擊！ ${event.damage}`, textColors.counter)
    } else if (event.type === 'shield-absorbed') {
      this.float(this.above(snapshot.player), `護盾 -${event.amount}`, textColors.shield)
    } else if (event.type === 'attack') {
      const toPlayer = event.target.kind === 'player'
      const at = this.positionOf(event.target, snapshot)
      if (!at) return
      this.swing(event.attacker, at)
      this.launch(event, at, snapshot)
      const text = event.hit ? String(event.damage) : '未命中'
      const color = !event.hit ? textColors.miss : toPlayer ? textColors.damageTaken : textColors.damageDealt
      this.float(this.above(at), text, color)
    }
  }

  /** 浮動文字；文字另記一份給 E2E 的 HudReport 看（Phaser 畫的，DOM 看不到）。 */
  private float(at: Point, text: string, color: string) {
    this.floated.push(text)
    if (this.floated.length > maxFloatLog) this.floated.shift()
    floatText(this, at, text, color, panelDepth - 1)
  }

  private positionOf(actor: Actor, snapshot: Snapshot): Point | null {
    if (actor.kind === 'player') return snapshot.player
    if (actor.kind === 'companion') return snapshot.companions.find(companion => companion.id === actor.id) ?? null
    return this.monsters.positionOf(actor.id)
  }

  /** 遠程武器與法術的出手：從出手的一方飛到被打的格子 to；近戰沒有飛行物。 */
  private launch(event: Extract<GameEvent, { type: 'attack' }>, to: Point, snapshot: Snapshot) {
    const kind: Flight | null = event.magic ? 'spell' : event.ranged ? 'arrow' : null
    const from = this.positionOf(event.attacker, snapshot)
    if (!kind || !from) return
    this.flights[kind] += 1
    flyProjectile(this, this.chest(from), this.chest(to), kind, panelDepth - 1)
  }

  /** 滑鼠停在快捷欄的範圍技能上時，這個技能的目標形狀；其餘為 null（單體技能不需要預覽）。 */
  private hoveredShape(snapshot: Snapshot) {
    const slot = this.hotbar.hoveredSlot
    const entry = slot === null ? null : snapshot.hotbar[hotbarPages.slotOf(slot)]
    return entry?.kind === 'skill' ? (this.sim.skills[entry.effectiveSkillId]?.shape ?? null) : null
  }

  /** 出手的一方朝被打的格子 target 做攻擊姿勢。 */
  private swing(attacker: Actor, target: Point) {
    const toward = project(target)
    if (attacker.kind === 'player') this.player.attackToward(this.now, toward)
    else if (attacker.kind === 'monster') this.monsters.attackToward(attacker.id, toward, this.now)
  }

  /** 點擊位置被畫在深度 depth 之前的建築蓋住。 */
  private isBuildingInFront(world: Point, depth: number): boolean {
    return this.layer.buildings.some(building => depthOf(building) > depth && buildingCovers(building, world))
  }

  private chest(tile: Point): Point {
    const at = project(tile)
    return { x: at.x, y: at.y - flightHeight }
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
