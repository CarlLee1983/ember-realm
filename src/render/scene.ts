import Phaser from 'phaser'
import { isTravel, type Actor, type GameEvent } from '../core/events'
import type { Game, Snapshot } from '../core/game'
import { physicalMap, sameSpace, spaceOf } from '../core/overland'
import { actorsInView, nearView } from './actor-window'
import { enhancedName } from '../core/items'
import type { Point, Tile } from '../core/map'
import { ActorSprite, type AttackKind, type Pose } from './actor-sprite'
import { ammoDisplay } from './ammo-display'
import { artPaths, fallbackTextureUrl, loadArt, missingArt, playerTexture } from './art'
import { preparingFrames, syncFrameRoster } from './frame-preload'
import { playerIdentity } from './creature-motion'
import { presentLoot, readingGuide, rawFrame, gameplayPaused } from '../play-session'
import { TravelFxView } from './travel-fx-view'
import { BattleFx, type BattleFxReport } from './battle-fx'
import { BossLine } from './boss-line'
import { paintControls, hovered, readControlsLog } from './overlay/forge-hud'
import { mountMinimap } from './overlay/minimap'
import { paintHearthRing } from './overlay/hearth-ring'
import { companionTargeting, spellTargeting } from './companion-targeting'
import { bindMuteKey } from './audio/mute-key'
import { enemyCastCue, playerCastCue } from './audio/cues'
import { CastWarning } from './cast-warning'
import { profiles, type Profile } from '../data/impact-profiles'
import { playerProfile } from './audio/impacts'
import { SoundPlayer, type AudioReport } from './audio/sound-player'
import { floatText } from './floating-text'
import { GroundItemViews } from './ground-item-views'
import { hotbarPages } from './hotbar-page'
import { HotbarView } from './hotbar-view'
import { PlayerBars, playerBarsHeight } from './player-bars'
import { Hud } from './hud'
import { cameraScroll } from './view-density'
import { depthOf, PANEL_HEIGHT, project, TILE, unproject, VIEW } from './iso'
import { preloadImages } from './image-packs'
import { preloadMapDecor } from './map-decor'
import { preloadCaves } from './cave'
import { Silhouettes } from './silhouette'
import { CompanionViews } from './companion-views'
import { MapLayer } from './map-layer'
import type { View } from './ground-pieces'
import { EnterVeil } from './enter-veil'
import { describeDeathLoss, describeEvent } from './messages'
import { bladeContact, hitArt, meleeFx, showHit, type Slash } from './melee-fx'
import { labelPoint, MonsterViews } from './monster-views'
import { epicDrop, notableDrop, goldPickup } from './notable'
import { NpcViews } from './npc-views'
import { rejectMessages } from './overlay/labels'
import { characterRules } from '../data/character'
import { bowRelease, maxFrameMs, meleeContact, releaseMs, SceneClock } from './frame-clock'
import { frameStats, fullFrameFailures } from './full-frames'
import { flyProjectile, type Flight } from './projectile'
import { SkillPreview } from './skill-preview'
import { goldColor, palette, panelDepth, panelLayout, rarityColors, reputationColors, textColors } from './theme'

/** 給 E2E 觀察：美術是否都載入，以及玩家與怪物此刻的姿勢。 */
export interface ArtReport {
  readonly total: number
  readonly missing: readonly string[]
  readonly frameFailures: readonly string[]
  readonly battleFx: BattleFxReport
  readonly lastSlash: Slash | null
  readonly targetBar: MonsterViews['targetBar']
  readonly targetSword: MonsterViews['targetSword']
  readonly hoverName: MonsterViews['hoverName']
  readonly playerPose: Pose
  /** 玩家目前畫的圖（紋理鍵）：依職業、裝備、攻擊姿勢與形態切換。 */
  readonly playerTexture: string
  readonly playerFrame: ReturnType<ActorSprite['frame']>
  readonly monsterFrames: ReturnType<MonsterViews['frames']>
  readonly companionFrames: ReturnType<CompanionViews['frames']>
  readonly npcFrames: ReturnType<NpcViews['frames']>
  readonly monsterTextures: Readonly<Record<number, string>>
  readonly npcTextures: Readonly<Record<string, string>>
  readonly companionTextures: Readonly<Record<number, string>>
  readonly monsterPoses: Readonly<Record<number, Pose>>
}

/** 給 E2E 觀察：底部面板的動態內容（Phaser 畫的，DOM 看不到）與畫面自己畫的動畫、預覽。 */
export interface HudReport {
  /** HP 條上的文字（含護盾）。 */
  readonly hp: string
  /** 玩家頭上名字標籤的文字與顏色。 */
  readonly nameTag: { readonly text: string; readonly color: string; readonly gap: number }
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
  /** 到目前為止冒過的浮動文字（升級、強化結果、掉寶名稱等），由舊到新。 */
  readonly floats: readonly string[]
  /** 畫面上緣的首領狀態一行字；目前地圖沒有首領時為空字串。 */
  readonly boss: string
  /** 怪物範圍施法的地面預警：目前畫著的格子（結算後清空）與到目前為止開始過幾次前搖。 */
  readonly warning: { readonly tiles: readonly Tile[]; readonly started: number }
}

/** 浮動文字出現的位置離腳下的高度（像素）。 */
const floatHeight = 78 + playerBarsHeight + 2
/** HudReport 最多留幾則浮動文字（只給 E2E 看，不讓它無限增長）。 */
const maxFloatLog = 50
/** 玩家名字標籤離腳下的高度（像素）。 */
const playerNameGap = 58 + playerBarsHeight + 2

export class WorldScene extends Phaser.Scene {
  private minimap!: ReturnType<typeof mountMinimap>
  private artFailed = false
  private battleFx!: BattleFx
  // 接觸早於本幀換裝和視圖建立，等 sync 再交給實際顯示的角色。
  private playerImpact = 0
  private readonly monsterImpacts = new Map<number, number>()
  private readonly companionImpacts = new Map<number, number>()
  private lastSlash: Slash | null = null
  private player!: ActorSprite
  private nameTag!: Phaser.GameObjects.Text
  private playerBars!: PlayerBars
  private nameLift = 0
  private companions!: CompanionViews
  private monsters!: MonsterViews
  private npcs!: NpcViews
  private groundItems!: GroundItemViews
  private travelFx!: TravelFxView
  private hud!: Hud
  private hotbar!: HotbarView
  private preview!: SkillPreview
  private bossLine!: BossLine
  private castWarning!: CastWarning
  private silhouettes!: Silhouettes
  private readonly flights: Record<Flight, number> = { arrow: 0, spell: 0 }
  private audio!: SoundPlayer
  private playerVoice!: Profile
  /** 到目前為止冒過的浮動文字，由舊到新。 */
  private readonly floated: string[] = []
  /** 目前畫著的地圖：地面、建築、切換點。換地圖時重建。 */
  private layer!: MapLayer
  private veil!: EnterVeil
  private bounds!: ReturnType<typeof MapLayer.boundsFor>
  private mapId = ''
  private outdoorScroll?: Point
  private layers = 0
  private updates = 0
  readingFrame = false
  private updateMs = 0
  private peakUpdateMs = 0
  /** 最近一幀的時間（毫秒），姿勢動畫與事件觸發的出手共用。 */
  private readonly sceneClock = new SceneClock()
  private now = 0
  private frameSnapshot!: Snapshot

  /** onReady 在美術載完、場景建好之後呼叫一次；E2E 的觀察入口等到那時才出現。 */
  constructor(
    private readonly sim: Game,
    private readonly onReady: () => void,
    private readonly onLoading: (percent: number | null) => void,
  ) {
    super('world')
  }

  preload() {
    let sent = 0
    // 圖片下載和解碼失敗都由 loaderror 處理，原圖沿用同一紋理鍵。
    this.load.imageLoadType = 'HTMLImageElement'
    preloadImages(this, image => {
      loadArt(this, image)
      preloadMapDecor(this, image)
      preloadCaves(this)
    }, file => {
      const fallback = typeof file.url === 'string' && fallbackTextureUrl(file.url)
      if (fallback) this.load.image(file.key, fallback)
      else this.artFailed = true
    })
    this.load.on('progress', (fraction:number) => {
      const progress = Math.floor(fraction * 20) * 5
      if (progress > sent) {
        sent = progress
        this.onLoading(progress)
      }
    })
  }

  beforeCanvasResize() {
    this.travelFx?.beforeResize(this.sim.hasPendingTravel())
  }

  private fitCamera() {
    const camera = this.cameras.main.setOrigin(0)
    let resolution = 1
    const fitText = (object: Phaser.GameObjects.GameObject) => {
      if (object instanceof Phaser.GameObjects.Text) object.setResolution(resolution)
    }
    const resize = () => {
      camera.setZoom(this.scale.width / VIEW.width, this.scale.height / VIEW.height)
      // 文字紋理向上取整，拖曳視窗時只在跨倍率時重繪。
      const next = Math.ceil(Math.max(camera.zoomX, camera.zoomY))
      if (resolution === next) return
      resolution = next
      this.children.getChildren().forEach(fitText)
    }
    resize()
    this.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, fitText)
    this.scale.on(Phaser.Scale.Events.RESIZE, resize)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, resize)
      this.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, fitText)
    })
  }

  create() {
    if (this.artFailed || missingArt(this).length) {
      this.onLoading(null)
      return
    }
    this.fitCamera()
    this.minimap = mountMinimap(this.sim.world, this.game.canvas)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.minimap.destroy)
    this.battleFx = new BattleFx(this, this.sim.skills, (id, snapshot) => {
      const actor = { kind: 'monster', id } as const
      return this.positionOf(actor, snapshot) ?? this.spawnOf(actor, snapshot)?.at
    }, (event, lethal) => {
      this.monsters.takeHit(event, this.now, this.frameSnapshot.player, this.player, lethal)
      const duration = this.sim.receiveImpact?.(event) ?? 0
      if (duration <= 0) return
      if (event.type === 'counter-struck') this.monsterImpacts.set(event.monsterId, duration)
      else if (event.target.kind === 'player') this.playerImpact = duration
      else if (event.target.kind === 'monster') this.monsterImpacts.set(event.target.id, duration)
      else this.companionImpacts.set(event.target.id, duration)
    }, id => this.monsters.heightOf(id))
    this.travelFx = new TravelFxView(this)
    this.audio = new SoundPlayer(this)
    bindMuteKey(this.sim)
    this.player = new ActorSprite(this, playerTexture(this.sim.snapshot(), false))
    this.playerBars = new PlayerBars(this.add.graphics())
    this.nameTag = this.add.text(0, 0, '', { ...panelLayout.labelFont, color: textColors.body, stroke: textColors.outline, strokeThickness: 3 }).setOrigin(0.5, 1)
    this.companions = new CompanionViews(this)
    this.silhouettes = new Silhouettes(this)
    this.monsters = new MonsterViews(this, this.minimap.cornerBounds)
    this.groundItems = new GroundItemViews(this)
    this.drawPanel()
    this.hud = new Hud(this)
    this.hotbar = new HotbarView(this)
    this.preview = new SkillPreview(this)
    this.bossLine = new BossLine(this, () => this.audio.bossEntrance())
    this.castWarning = new CastWarning(this)
    this.frameSnapshot = this.sim.snapshot()
    this.npcs = new NpcViews(this, [])
    this.trackView(this.frameSnapshot, true)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0 || !this.overWorld(pointer)) return
      if (this.travelFx.consumeWorldClick(this.now, this.sim.hasPendingTravel())) return
      const { world, monsterId, direct, npcId, groundItemId } = this.hitAt(pointer)
      if (spellTargeting.pending()) {
        const spell = spellTargeting.validate(this.sim.snapshot())
        if (!spell || monsterId === null) return
        spellTargeting.cancel()
        const result = this.sim.dispatch({ type: 'use-hotbar', slot: spell.slot, monsterId })
        if (!result.ok) this.hud.addMessage({ text: rejectMessages[result.reason], color: textColors.damageTaken })
        return
      }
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
        if (result.ok) return
        this.hud.addMessage({ text: rejectMessages[result.reason], color: textColors.damageTaken })
        // 點的其實是怪物旁的地面，不能攻擊時照樣走過去，才撤退得了。
        if (!direct) this.sim.dispatch({ type: 'move', to: unproject(world) })
        return
      }
      if (npcId !== null) {
        this.sim.dispatch({ type: 'interact', npcId })
        return
      }
      this.sim.dispatch(groundItemId === null ? { type: 'move', to: unproject(world) } : { type: 'pick-up', groundItemId })
    })
    this.veil = new EnterVeil(this, this.onReady)
  }

  update(_time: number, delta: number) {
    if (!this.player) return
    const started = performance.now()
    const step = Math.min(delta, maxFrameMs)
    // 讓 Phaser 繼續採樣幀間距，避免闔上圖鑑時補跑暫停的動畫。
    const paused = gameplayPaused()
    this.tweens.timeScale = paused ? 0 : 1
    this.now = this.sceneClock.advance(paused ? 0 : step)
    const time = this.now
    this.sim.advance(step)
    const snapshot = rawFrame(this.sim)
    this.frameSnapshot = snapshot
    this.audio.setMuted(snapshot.muted)
    const events = this.sim.drainEvents()
    const changed = events.some(e => e.type === 'map-changed')
    // 同空間回城、傳送或重生不重建地圖，但舊的受擊姿勢也必須結束。
    const relocated = events.some(e => isTravel(e) || e.type === 'player-died')
    if (changed || relocated) spellTargeting.cancel()
    if (!changed && relocated) {
      this.monsters.reset()
      this.companions.reset()
    }
    const visible = this.trackView(snapshot, changed)
    if (changed) this.veil.drop()
    this.veil.update(this.layer.loadingRocks)
    const job = snapshot.character?.classId ?? 'warden'
    const form = snapshot.form?.id
    const { inventory } = snapshot
    // 變身不卸裝。沿用核心對武器傷害類別的限制，讓徒手攻擊也顯示為徒手。
    const equipped = inventory.weaponType
    const weapon = equipped && form && !this.sim.forms[form].weaponClasses.includes(this.sim.weaponTypes[equipped].damageClass)
      ? null : equipped
    const baseMs = weapon ? inventory.equipment.weapon?.[0]?.intervalMs ?? this.sim.weaponTypes[weapon].intervalMs : characterRules.attackIntervalMs
    const attackSpeed = snapshot.character?.derived.attackSpeed ?? 100
    this.playerImpact = 0
    this.monsterImpacts.clear()
    this.companionImpacts.clear()
    if (this.battleFx.begin(events, snapshot, time, meleeContact(baseMs, attackSpeed), this.outdoorScroll, bowRelease(baseMs, attackSpeed))) {
      this.player.resetMotion()
      this.nameLift = 0
      this.lastSlash = null
    }
    this.player.equipVisual(playerIdentity(job, form), playerTexture(snapshot, false), {
      id: form ?? job,
      weapon,
      shield: !!inventory.equipment.offhand?.[0],
      ember: !!weapon && inventory.equipment.weapon?.[0]?.id === 'cinder-blade',
    })
    this.playerVoice = playerProfile({
      body: inventory.equipment.body?.[0]?.armorMaterial,
      offhand: inventory.equipment.offhand?.[0]?.armorMaterial,
    }, form, weapon)
    this.battleFx.present(events, id => this.monsters.hpOf(id), (event, repeatedLevel) => this.show(event, snapshot, repeatedLevel))
    this.audio.flushWarnings(snapshot.monsters)
    this.audio.flushContacts()
    const { player } = snapshot
    const at = project(player)
    const dashed = events.some(e => e.type === 'dashed' && this.battleFx.onCurrentMap(e))
    if (this.playerImpact > 0) this.player.receiveImpact(time, this.playerImpact)
    this.player.update(time, at, depthOf(player), dashed)
    this.travelFx.update(events, time, this.player.container)
    this.companions.sync(snapshot.companions, time, this.companionImpacts)
    const spells = events.filter(e => e.type === 'monster-spell').filter(e => this.battleFx.onCurrentMap(e))
    this.monsters.sync(this.battleFx.visibleMonsters(visible.monsters), snapshot.player.target, time, player, id => this.battleFx.pendingDamage(id), spells, this.monsterImpacts)
    const visibleItems = this.battleFx.visibleItems(snapshot.groundItems)
    this.groundItems.sync(visibleItems, this.outdoorScroll)
    this.silhouettes.update([
      ...[this.player.figure, ...this.companions.figures()].map(figure => ({ figure, side: 'friend' as const })),
      ...this.monsters.figures().map(figure => ({ figure, side: 'foe' as const })),
      ...this.groundItems.figures().map(figure => ({ figure, side: 'loot' as const })),
    ], this.layer.walls())
    const available = presentLoot(this.sim, snapshot, visibleItems, id => this.battleFx.pendingBagged(id))
    const shown = this.battleFx.hudSnapshot(available)
    this.updateNameTag(shown, at, visible.monsters, paused ? 0 : step)
    this.playerBars.update(shown.character, this.nameTag)
    this.hud.update(shown.character, shown.inventory, shown.shield, shown.deathGrade)
    paintControls(shown)
    // 鏡頭與怪物會移動，即使指標停住也要用當幀的遮擋和點選範圍。
    const pointer = this.input.activePointer
    const canvas = this.game.canvas
    const hoveredId = canvas.matches(':hover') && this.overWorld(pointer) ? this.hitAt(pointer).monsterId : null
    const hover = hoveredId !== null
    this.monsters.hover(hoveredId)
    if (spellTargeting.pending()) spellTargeting.hoverMonster(hover)
    canvas.classList.toggle('attack-hover', hover && !spellTargeting.pending() && companionTargeting.pending() === null)
    paintHearthRing(shown)
    this.minimap.update(shown)
    this.hotbar.update(shown.hotbar, ammoDisplay(shown.inventory, this.sim.weaponTypes))
    if (!paused) {
      const camera = this.cameras.main
      const boss = this.monsters.nearbyBoss(player, { x: camera.scrollX, y: camera.scrollY }, this.bossLine.activeId, id => this.battleFx.pendingDamage(id).total)
      this.bossLine.update(shown.bosses, shown.mapId, boss, time)
    }
    const map = physicalMap(this.sim.world, this.mapId)
    this.castWarning.update(snapshot.monsters, map)
    this.preview.update(this.hoveredShape(snapshot), map, player, snapshot.monsters, player.target)
    this.readingFrame = paused && !events.length && !this.travelFx.texture &&
      readingGuide() && !preparingFrames() && frameStats().pending === 0
    this.updates++
    this.updateMs = performance.now() - started
    this.peakUpdateMs = Math.max(this.peakUpdateMs, this.updateMs)
  }

  /** 玩家頭上的名字標籤：顏色依聲望級（配色在主題檔）。 */
  private updateNameTag({ character, player }: Snapshot, at: Point, nearby: Snapshot['monsters'], step: number) {
    // 接近時先讓出上舉空間。原地出招要趕在劍尖升起前移開，連擊間保持高度。
    const pose = this.player.pose(this.now)
    const attacking = pose === 'attack'
    // 用腳點和原本的雙槽底緣判斷，避免名牌升起或怪物撲擊時反覆切換。
    const lift = attacking || player.target !== null || nearby.some(monster => {
      if (monster.mode !== 'aggro') return false
      const foot = project(monster)
      const behind = at.y - foot.y
      return behind > 0 && behind <= TILE.height &&
        Math.abs(at.x - foot.x) < Math.min(TILE.width / 2, this.monsters.halfWidthOf(monster.id)) &&
        behind + this.monsters.heightOf(monster.id) >= playerNameGap - playerBarsHeight - 1
    })
    if (lift) {
      this.nameLift = Math.min(this.player.attackHeadroom, this.nameLift + step / (attacking ? 2 : 5))
    } else {
      this.nameLift = Math.max(0, this.nameLift - step / 6)
    }
    // 跨步時喪鐘騎士的頭盔會升至腳點上方 60 像素。減少動態時第一幀即為命中姿勢。
    if (pose !== 'idle') this.nameLift = Math.max(6, this.nameLift)
    this.nameTag
      .setText(character?.name ?? '')
      .setColor(character ? reputationColors[character.reputationTier] : textColors.body)
      .setPosition(at.x, at.y - playerNameGap - Math.round(this.nameLift))
      // 巨型怪物站在玩家前一排時，翅膀仍在名字與雙槽下方。
      .setDepth(panelDepth - 2)
  }

  /** 畫面目前畫的是哪張地圖，給 E2E 觀察場景切換後畫面確實重畫。 */
  drawnMapId(): string {
    return this.mapId
  }

  /** QA 逐幀記錄鏡頭、地表與角色的常駐量。updateMs 含模擬，不含瀏覽器繪製。 */
  landReport() {
    const camera = this.cameras.main
    return {
      ...this.layer.stats(), mapId: this.mapId, spaceId: spaceOf(this.sim.world, this.mapId),
      layers: this.layers, updates: this.updates, updateMs: this.updateMs, peakUpdateMs: this.peakUpdateMs,
      scroll: { x: camera.scrollX, y: camera.scrollY },
      monsters: this.monsters.size, npcs: this.npcs.size, items: this.groundItems.size,
      simulatedMonsters: this.frameSnapshot.monsters.length, frames: frameStats(), preparing: preparingFrames(),
      veiledItems: this.silhouettes.count('loot'), veiled: this.veil.shown,
    }
  }

  groundCanvas(view: View) { return this.layer.groundCanvas(view) }

  /** 訊息欄目前的訊息，給 E2E 觀察。 */
  messages(): readonly string[] {
    return readControlsLog()
  }

  /** 底部面板與動畫的狀況，給 E2E 觀察。 */
  hudReport(): HudReport {
    const { hotbar } = this.sim.snapshot()
    const blocked = hotbar.flatMap((slot, index) => (slot?.kind === 'skill' && slot.formBlocked ? [index] : []))
    return { hotbar: { page: hotbarPages.current(), label: this.hotbar.pageReport, blocked }, brands: this.monsters.brands(), hp: this.hud.hpLabel, nameTag: { text: this.nameTag.text, color: String(this.nameTag.style.color), gap: this.player.container.y - this.nameTag.y }, grade: this.hud.gradeLabel, load: this.hud.loadReport, satiety: this.hud.satietyReport, ammo: this.hotbar.ammoReport, flights: { ...this.flights }, preview: this.preview.affected, floats: [...this.floated], boss: this.bossLine.label, warning: { tiles: this.castWarning.tiles, started: this.castWarning.started } }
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
    return {
      total: artPaths.length,
      missing: missingArt(this),
      frameFailures: fullFrameFailures(),
      battleFx: this.battleFx.report(this.travelFx.texture),
      lastSlash: this.lastSlash,
      targetBar: this.monsters.targetBar,
      targetSword: this.monsters.targetSword,
      hoverName: this.monsters.hoverName,
      playerPose: this.player.pose(this.now),
      playerTexture: this.player.texture,
      playerFrame: this.player.frame(this.now),
      monsterFrames: this.monsters.frames(this.now),
      companionFrames: this.companions.frames(this.now),
      npcFrames: this.npcs.frames(),
      npcTextures: this.npcs.textures(),
      monsterTextures: this.monsters.textures(),
      companionTextures: this.companions.textures(),
      monsterPoses: this.monsters.poses(this.now),
    }
  }

  /** 把一個核心事件變成訊息欄文字、浮動文字與音效。 */
  private show(event: GameEvent, snapshot: Snapshot, repeatedLevel: boolean) {
    const remoteDrop = this.outdoorScroll && (event.type === 'loot-dropped' || event.type === 'loot-bagged') &&
      !nearView(project(event), this.outdoorScroll)
    if (event.type !== 'attack' && !remoteDrop && !repeatedLevel) this.audio.play(event)
    this.castWarning.onEvent(event)
    const current = this.battleFx.onCurrentMap(event)
    const message = describeEvent(event, id => current
      ? this.monsters.nameOf(id) ?? snapshot.monsters.find(m => m.id === id)?.name ?? this.battleFx.departedMonster(id) ?? '怪物'
      : this.battleFx.departedMonster(id) ?? '怪物')
    // 造成死亡的那一擊已結算。保留紀錄，但不要在重生地點重播攻擊。
    if (message && (event.type !== 'attack' || !current)) this.hud.addMessage(message)
    for (const line of describeDeathLoss(event)) this.hud.addMessage(line)
    if (remoteDrop || repeatedLevel) return
    const drop = notableDrop(event)
    // 自動入袋已有音效、金額與訊息，避免讓金幣數字蓋住同一擊的升級提示。
    const gold = event.type === 'picked-up' ? goldPickup(event) : null
    if (event.type === 'skill-used' && current) {
      const stroke = this.battleFx.stroke(event)
      const cue = playerCastCue(this.sim.skills[event.skillId])
      if (cue && !snapshot.muted) {
        this.battleFx.after(stroke?.wait ?? 0, () => this.audio.cast(cue, 'player'), { player: true })
      }
      if (stroke?.aim) {
        this.playerStroke(event, stroke.aim, stroke.spell ? 'spell' : 'arrow')
        if (stroke.spell) this.flights.spell++
        else this.battleFx.after(stroke.wait + stroke.contactAt, () => this.audio.bowRelease(), { player: true })
        if (event.skillId === 'pierce-shot') this.flights.arrow++
      }
    } else if ((event.type === 'monster-spell-started' || event.type === 'monster-spell') && current && !snapshot.muted) {
      const caster = snapshot.monsters.find(m => m.id === event.monsterId)
      if (!caster || (this.outdoorScroll && !nearView(project(caster), this.outdoorScroll) && !nearView(project(event.center), this.outdoorScroll))) return
      const cue = enemyCastCue(caster.kind, event.name, event.type === 'monster-spell-started')
      // 一般咒語自帶起手，犬吼在張嘴的那一格才響。
      if (!cue) return
      if (event.type === 'monster-spell-started') this.audio.warn(caster.id, event.name, cue)
      else this.battleFx.after(cue === 'hound-fire' ? releaseMs : 0, () => this.audio.cast(cue, 'enemy'), { player: false })
    } else if (event.type === 'killed' && current) {
      this.monsters.finish(event.monsterId)
    } else if (event.type === 'boss-killed') {
      const at = this.monsters.positionOf(event.monsterId)
      if (at && this.battleFx.onCurrentMap(event)) this.battleFx.bossFall(at)
    } else if (event.type === 'level-up') {
      if (this.battleFx.onCurrentMap(event)) this.battleFx.levelUp(snapshot.player)
      this.float(this.above(snapshot.player, this.player.attackHeadroom), '升級！', textColors.levelUp)
    } else if ((event.type === 'loot-dropped' || event.type === 'loot-bagged') && drop) {
      this.float(this.above(event), epicDrop(event) ? `★ ${enhancedName(drop)} ★` : enhancedName(drop), rarityColors[drop.rarity])
    } else if (event.type === 'enhanced') {
      const success = event.result === 'success'
      this.float(this.above(snapshot.player, this.player.attackHeadroom), success ? `強化成功 +${event.after}` : '毀損！', success ? textColors.enhanceSuccess : textColors.damageTaken)
    } else if (gold) {
      this.float(this.above(snapshot.player, this.player.attackHeadroom), `+${gold.amount}`, goldColor)
    } else if (event.type === 'counter-struck') {
      const at = this.monsters.positionOf(event.monsterId)
      if (at) this.float(this.above(at), '反擊！', textColors.counter)
    } else if (event.type === 'shield-absorbed') {
      this.float(this.above(snapshot.player, this.player.attackHeadroom), '護盾吸收', textColors.shield)
    } else if (event.type === 'attack') {
      if (!current) return
      const at = this.positionOf(event.target, snapshot) ?? this.spawnOf(event.target, snapshot)?.at
      if (!at) return
      if (this.outdoorScroll && !nearView(project(at), this.outdoorScroll)) {
        const from = this.positionOf(event.attacker, snapshot)
        if (!from || !nearView(project(from), this.outdoorScroll)) {
          if (message) this.hud.addMessage(message)
          return
        }
      }
      // 畫面使用本幀位置。若核心已移除目標，保留最後一幀或出手時的落點。
      const target = () => this.positionOf(event.target, this.frameSnapshot) ?? at
      const impact = this.swing(event, target, snapshot)
      // 排程時固定音色，致命箭落地時原怪物可能已從快照和視圖消失。
      const sourceVoice = this.voiceOf(event.attacker, snapshot)
      const targetVoice = this.voiceOf(event.target, snapshot)
      if (sourceVoice.strike === 'knell' && !snapshot.muted) {
        this.battleFx.meleeSwing(event, impact, lateMs => this.audio.knellSwing(lateMs))
      }
      // 傷害量留在訊息欄。只有未命中才需要預留頭上的提示位置。
      const missHeight = event.hit ? undefined : event.target.kind === 'monster'
        ? this.monsters.heightOf(event.target.id) + 30
        : floatHeight + (event.target.kind === 'player' ? this.player.attackHeadroom : 0)
      this.battleFx.after(impact, () => {
        if (message) this.hud.addMessage(message)
        this.audio.contact(event, sourceVoice, targetVoice)
        if (missHeight !== undefined) {
          const origin = event.target.kind === 'monster' ? labelPoint(target(), this.frameSnapshot.player) : project(target())
          this.float({ x: origin.x, y: origin.y - missHeight }, '未命中', textColors.miss)
        }
      }, {
        player: event.attacker.kind === 'player',
        hit: event.hit && event.target.kind === 'monster' ? { id: event.target.id, damage: event.damage } : undefined,
      })
    }
  }

  /** 浮動文字；文字另記一份給 E2E 的 HudReport 看（Phaser 畫的，DOM 看不到）。 */
  private float(at: Point, text: string, color: string) {
    this.floated.push(text)
    if (this.floated.length > maxFloatLog) this.floated.shift()
    floatText(this, at, text, color, panelDepth - 1)
  }

  private spawnOf(actor: Actor, snapshot: Snapshot) {
    if (actor.kind !== 'monster') return
    const map = physicalMap(this.sim.world, snapshot.mapId)
    const index = actor.id - 1
    return map.monsterSpawns[index] ?? map.bossSpawns[index - map.monsterSpawns.length]
  }

  private voiceOf(actor: Actor, snapshot: Snapshot): Profile {
    if (actor.kind === 'player') return this.playerVoice
    const point = this.positionOf(actor, snapshot)
    const kind = point && 'kind' in point && typeof point.kind === 'string' ? point.kind : this.spawnOf(actor, snapshot)?.kind
    return kind && profiles[kind] || { body: 'flesh', strike: 'fist', rate: 1 }
  }

  private positionOf(actor: Actor, snapshot: Snapshot): Point | null {
    if (actor.kind === 'player') return snapshot.player
    if (actor.kind === 'companion') return this.companions.positionOf(actor.id, snapshot.companions)
    return snapshot.monsters.find(monster => monster.id === actor.id) ?? this.monsters.positionOf(actor.id)
  }

  /** 滑鼠停在快捷欄的範圍技能上時，這個技能的目標形狀；其餘為 null（單體技能不需要預覽）。 */
  private hoveredShape(snapshot: Snapshot) {
    const slot = hovered.index ?? this.hotbar.hoveredSlot
    const entry = slot === null ? null : snapshot.hotbar[hotbarPages.slotOf(slot)]
    return entry?.kind === 'skill' ? (this.sim.skills[entry.effectiveSkillId]?.shape ?? null) : null
  }

  private playerStroke(event: GameEvent, toward: () => Point, kind: AttackKind) {
    const { wait, contactAt } = this.battleFx.stroke(event)!
    const start = this.now + wait
    const look = this.player.attackLook()
    this.battleFx.after(wait, () => this.player.attackToward(start, toward, kind, project(this.frameSnapshot.player), contactAt, look), { player: true })
  }

  /** 只排畫面和音效，傷害由核心在出手時結算。多段技能在這裡只加一次段間距。 */
  private swing(event: Extract<GameEvent, { type: 'attack' }>, target: () => Point, snapshot: Snapshot) {
    const { attacker } = event
    const kind = event.magic ? 'spell' : event.ranged ? 'arrow' : 'melee'
    const toward = () => project(target())
    const targetId = event.target.kind === 'monster' ? event.target.id : undefined
    const chest = () => this.battleFx.chest(toward(), targetId)
    const from = this.positionOf(attacker, snapshot)
    const impact = this.battleFx.impactDelay(event)
    const stroke = this.battleFx.stroke(event)
    if (stroke?.pierceImpact || stroke?.spell) return impact
    // 怪物術法由 monster-spell 對鎖定格施放一次。各受擊者只保留命中排程，不再補射追蹤彈。
    if (event.magic && attacker.kind === 'monster') return impact
    if (attacker.kind === 'player') this.playerStroke(event, toward, kind)
    else if (attacker.kind === 'monster') this.monsters.attackToward(attacker.id, toward, this.now, kind, from ? project(from) : undefined)
    else this.companions.attackToward(attacker.id, toward, this.now, kind, from ? project(from) : undefined)

    if (kind !== 'melee') {
      if (!from) return impact
      const release = this.battleFx.releaseDelay(event)
      this.flights[kind]++
      const shooter = () => this.battleFx.chest(project(this.positionOf(attacker, this.frameSnapshot) ?? from),
        attacker.kind === 'monster' ? attacker.id : undefined)
      const byPlayer = attacker.kind === 'player'
      if (byPlayer && kind === 'arrow') this.battleFx.after(release, () => this.audio.bowRelease(), { player: true })
      flyProjectile(this.battleFx, shooter, chest, kind, byPlayer ? kind === 'arrow' && event.hit : showHit(event), release, byPlayer, impact)
      return impact
    }
    if (attacker.kind === 'player') {
      const blade = stroke?.blade
      if (blade === 'whirl') return impact
      const style = snapshot.form?.id === 'knell-knight' ? 'knell' : 'steel'
      this.lastSlash = style
      // 騎士劍身自帶刀風。空揮不在對手身上補接觸光，劍技仍照自己的軌跡播放。
      if (style === 'knell' && !blade && !event.hit) return impact
      const width = event.target.kind === 'monster' ? this.monsters.halfWidthOf(event.target.id) : 0
      const shape = event.skillId ? this.sim.skills[event.skillId]?.shape : undefined
      const start = snapshot.player, aim = target()
      const paint = () => {
        const player = this.frameSnapshot.player, end = target()
        const moved = player.x !== start.x || player.y !== start.y || end.x !== aim.x || end.y !== aim.y
        // 劍長及側向接觸仍依地面距離，避免體型差異改變可及判定。
        const origin = project(player)
        const at = bladeContact(origin, project(end), width, moved && (!shape || shape.kind === 'single'),
          targetId === undefined || !event.hit ? undefined : offset => this.monsters.contactCorrection(targetId, this.battleFx.chest(offset, targetId)))
        const from = this.battleFx.chest(origin), to = this.battleFx.chest(at, targetId)
        if (!blade) return meleeFx(this.battleFx, from, to, style)
        const angle = Math.atan2(to.y - from.y, to.x - from.x)
        const center = { x: to.x - 7 * Math.cos(angle), y: to.y - 7 * Math.sin(angle) }
        const finish = blade === 'finish'
        this.battleFx.play('dance/' + blade, center, finish ? 72 : 52, finish ? 260 : 158,
          { player: true, blade, angle, alpha: .96 })
      }
      this.battleFx.after(impact, () => {
        if (targetId !== undefined && event.hit) this.monsters.onMeleeContact(targetId, paint)
        else paint()
      }, { player: true })
    } else if (showHit(event)) {
      this.battleFx.after(impact, () => this.battleFx.play(hitArt, chest(), 22, 165), { player: false })
    }
    return impact
  }

  private overWorld(pointer: Phaser.Input.Pointer) {
    // CSS 與實體像素的換算可能讓底欄邊界少一個浮點尾數。
    return pointer.y < panelLayout.top * this.cameras.main.zoomY - 1e-7
  }

  private hitAt(pointer: Phaser.Input.Pointer) {
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    const covered = (depth: number) => this.isBuildingInFront(world, depth)
    const npcId = this.npcs.npcAt(world, covered)
    const groundItemId = this.groundItems.itemAt(world, covered)
    const direct = this.monsters.monsterAt(world, covered)
    // 小怪補足的範圍只搶地面的點擊，不搶 NPC 與掉落物。選目標時只有怪物能點，不必讓。
    const picking = spellTargeting.pending() !== null || companionTargeting.pending() !== null
    const nearby = picking || (npcId === null && groundItemId === null) ? this.monsters.monsterNear(world, covered) : null
    return { world, monsterId: direct ?? nearby, direct: direct !== null, npcId, groundItemId }
  }

  /** 點擊位置被畫在深度 depth 之前的建築蓋住。 */
  private isBuildingInFront(world: Point, depth: number): boolean {
    return this.layer.covers(world, depth)
  }

  private above(tile: Point, lift = 0): Point {
    const at = project(tile)
    return { x: at.x, y: at.y - floatHeight - lift }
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

  /** 只有物理空間切換才重建地圖。跨區沿用鏡頭限界、腳點和仍在視野中的角色。 */
  private trackView(snapshot: Snapshot, changed: boolean) {
    const { mapId, player } = snapshot
    const { world } = this.sim
    if (changed || !sameSpace(world, this.mapId, mapId)) {
      const map = physicalMap(world, mapId)
      this.lastSlash = null
      this.layer?.destroy()
      this.npcs.destroy()
      this.monsters.reset()
      this.companions.reset()
      this.groundItems.sync([])
      this.layer = new MapLayer(this, map, id => world.maps[id]?.name ?? id, mapId, world)
      this.layers++
      this.bounds = MapLayer.boundsFor(map)
    }
    this.mapId = mapId
    const camera = this.cameras.main
    const scroll = cameraScroll(project(player), this.bounds, camera.zoomX, camera.zoomY)
    camera.setScroll(scroll.x, scroll.y)
    this.layer.updateView(scroll)
    this.outdoorScroll = snapshot.spaceId === 'overland' ? scroll : undefined
    const visible = actorsInView(snapshot, scroll)
    this.layer.occlusion(visible, scroll)
    void syncFrameRoster(snapshot, scroll)
    this.npcs.greet(visible.npcs, project(player), snapshot.timeMs)
    return visible
  }
}
