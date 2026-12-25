import Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { ImpactEvent } from '../core/hit-reactions'
import type { Point } from '../core/map'
import type { MonsterSnapshot } from '../core/monsters'
import { actorBounds, type ActorBounds } from './actor-bounds'
import { itemIcon, monsterTexture } from './art'
import { ActorSprite, type Aim, type AttackKind, type Pose } from './actor-sprite'
import { nearView } from './actor-window'
import { BossAura } from './boss-aura'
import { CreatureMotion } from './creature-motion'
import { depthOf, project, TILE, VIEW } from './iso'
import { reducedFieldMotion } from './field-motion'
import { attackMs, contactMs, releaseMs } from './frame-clock'
import { bossRecoilPx, hitPauseMs, lethalPauseMs, recoilPx } from './hit-feel'
import { createMonsterRemains } from './monster-remains'
import { Debris } from './debris'
import { instanceScale } from './monster-size'
import type { HudBounds } from './overlay/minimap'
import { aggressiveMark, monsterStatusTints, palette, panelDepth, panelLayout, textColors } from './theme'

const targetBar = { width: 40, height: 5, gap: 8 }
const swordRadius = 14
// 旋轉後劍尖可超出圓底，預留整張方圖的半對角線。
const swordMargin = Math.ceil(swordRadius * Math.SQRT2)

/** 腳下紅圈略窄於輪廓，最多一格，維持原有的扁度與線寬。 */
const aggressiveRing = { widthRatio: .9, aspect: 14 / 32, thickness: 2 }

/** 怪物頭上的烙痕標示：「烙」加層數，貼在頭部右上。 */
const brandPrefix = '烙'
const brandMark = { dx: 12, color: '#ff9a8a' } as const

// 近戰時將名稱、血條和傷害移到玩家身旁，避免擋住玩家。
export function labelPoint(tile: Point, player: Point): Point {
  const at = project(tile)
  const hero = project(player)
  if (Math.abs(at.x - hero.x) < 54 && Math.abs(at.y - hero.y) < 70) {
    return { x: hero.x + (at.x < hero.x ? -54 : 54), y: at.y }
  }
  return at
}

/** 腳點以下仍算點到怪物的距離。 */
const feetMargin = 4
/** 每隻怪物至少有這麼大的點選範圍（世界像素），寬度不超出一格地磚。 */
const minTarget = { width: 48, height: 44 }

// 跳撲、突咬和重撞只移動畫面腳點，步距與戰鬥一律取原本的地格。
const preciseSilhouettes = new Set(['web-spinner', 'pit-weaver', 'hellhound', 'rift-drake', 'marsh-hydra', 'fallen-gargoyle', 'rock-centipede'])
/** 前搖中舉棒過頂、結算時砸下的物理重擊怪。 */
const overheadSmashes: ReadonlySet<string> = new Set(['brown-mane-brute'])
const reach = new Map<string, number>([
  ['rift-drake', 16], ['fallen-gargoyle', 12], ['marsh-hydra', 10], ['rock-centipede', 9],
  ...['ash-wolf', 'wire-hound', 'hellhound', 'moon-lynx', 'marble-hound', 'hunt-saffron-tiger', 'hunt-scorch-fang'].map(id => [id, 12] as const),
  ...['web-spinner', 'pit-weaver', 'scorch-mantis', 'glass-scorpion', 'rust-claw', 'fork-adder', 'peat-python', 'mine-worm', 'shell-croc'].map(id => [id, 9] as const),
  ...['cinder-boar', 'thorn-buck', 'oxide-ram', 'quill-ape', 'bog-bone-beast', 'hunt-lotus-bear'].map(id => [id, 7] as const),
])

function lungeOffset(view: View, now: number) {
  const strike = view.strike
  if (!strike) return
  const age = now - strike.start
  if (age >= attackMs || reducedFieldMotion() || view.sprite.pose(now) !== 'attack') {
    view.strike = undefined
    return
  }
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const amount = age < 60 ? -.24 * smooth(age / 60)
    : age < contactMs ? 1.24 * smooth((age - 60) / (contactMs - 60)) - .24
    : 1 - smooth((age - contactMs) / (attackMs - contactMs))
  return { x: strike.x * amount, y: strike.y * amount }
}

interface View {
  defeated?: boolean
  /** 致命一擊是玩家打的：記下出手的腳點，倒下時先停住再往反側散開。 */
  slainFrom?: Point
  ring?: Phaser.GameObjects.Ellipse
  strike?: Point & { start: number }
  offset?: Point
  readonly sprite: ActorSprite
  readonly aura?: BossAura
  /** 頭上的烙痕層數文字（沒有烙痕時隱藏）。 */
  readonly brand: Phaser.GameObjects.Text
  readonly bounds: ActorBounds
  monster: MonsterSnapshot
  overkill?: number
}

/** 怪物的精靈（圖依種類，主動怪腳下多一圈紅），加上選中怪物頭上的名稱與血條。 */
export class MonsterViews {
  private readonly views = new Map<number, View>()
  private readonly fading = new Map<number, {
    start: number
    sprite?: ActorSprite
    remains: ReturnType<typeof createMonsterRemains>
    /** 尚未播放的散架；停住時間過了才噴。 */
    burst?: { monster: MonsterSnapshot; height: number; from?: Point }
  }>()

  /** 活著、畫在場上的怪物。 */
  figures() {
    return [...this.views.values()].filter(view => !view.defeated).map(view => view.sprite.figure)
  }

  finish(id: number) {
    const view = this.views.get(id)
    if (view) view.defeated = true
  }

  private fadeDefeated(now: number, alive: ReadonlySet<number>) {
    for (const [id, entry] of this.fading) {
      const age = now - entry.start
      if (entry.burst && age >= 0) {
        this.debris.collapse(now, entry.burst.monster, entry.burst.height, entry.burst.from)
        entry.burst = undefined
      }
      if (age >= 5000 || alive.has(id)) {
        entry.remains.destroy()
        entry.sprite?.destroy()
        this.fading.delete(id)
        continue
      }
      entry.remains.setAlpha(Math.max(0, Math.min(age / 180, 1, (5000 - age) / 1000)))
      const sprite = entry.sprite
      if (!sprite) continue
      if (age >= 210) {
        sprite.destroy()
        entry.sprite = undefined
        continue
      }
      const t = Math.max(0, (age - 45) / 165)
      sprite.fade(1 - t * t * (3 - 2 * t), reducedFieldMotion() ? 0 : 5 * t * t)
      sprite.settle(now)
    }
  }

  /** 命中抵達時的手感：只認玩家打中怪物。被打中的頓挫並後仰，近戰的出手者一起停。 */
  takeHit(event: ImpactEvent, now: number, player: Point, attacker: Pick<ActorSprite, 'holdSwing'>, lethal = false) {
    if (event.type !== 'attack' || !event.hit || !event.damage || event.attacker.kind !== 'player' || event.target.kind !== 'monster') return
    const view = this.views.get(event.target.id)
    if (!view || reducedFieldMotion()) return
    this.debris.hit(now, view.monster, view.bounds.height, player)
    const pauseMs = lethal ? lethalPauseMs : hitPauseMs
    if (lethal) view.slainFrom = player
    view.sprite.hold(now, pauseMs)
    view.sprite.recoil(now, project(player), project(view.monster), view.monster.boss ? bossRecoilPx : recoilPx)
    if (!event.magic && !event.ranged) attacker.holdSwing(now, pauseMs)
  }

  private readonly meleeContacts: { id: number; paint: () => void }[] = []
  targetBar: { id: number; hp: number; name: string } | null = null
  private readonly targetBars: Phaser.GameObjects.Graphics
  private readonly sword: Phaser.GameObjects.Image
  private readonly targetName: Phaser.GameObjects.Text
  hoverName: { id: number; name: string } | null = null
  private readonly hoverLabel: Phaser.GameObjects.Text
  private readonly debris: Debris

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cornerBounds?: () => readonly HudBounds[],
  ) {
    this.debris = new Debris(scene)
    this.targetBars = scene.add.graphics().setDepth(panelDepth - 1)
    this.sword = scene.add.image(0, 0, itemIcon('iron-sword')).setDisplaySize(swordRadius * 2, swordRadius * 2).setDepth(panelDepth - 1).setVisible(false)
    const createLabel = () => scene.add
      .text(0, 0, '', { ...panelLayout.labelFont, color: textColors.body, stroke: textColors.outline, strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(panelDepth - 1)
    this.targetName = createLabel()
    this.hoverLabel = createLabel().setVisible(false)
  }

  /** 在滑鼠指到的怪物頭上顯示名稱；已鎖定的怪物有自己的名條，不重複顯示。 */
  hover(id: number | null) {
    const view = id === null || id === this.targetBar?.id ? undefined : this.views.get(id)
    this.hoverName = view ? { id: view.monster.id, name: view.monster.name } : null
    this.hoverLabel.setVisible(!!view)
    if (!view) return
    const at = project(view.monster)
    this.writeName(this.hoverLabel, view.monster, at.x, at.y - view.bounds.height - targetBar.gap)
  }

  private writeName(label: Phaser.GameObjects.Text, monster: MonsterSnapshot, x: number, y: number) {
    label
      .setText(monster.name)
      .setColor(monster.behaviour === 'aggressive' ? aggressiveMark.name : textColors.body)
      .setPosition(x, y)
  }

  get targetSword() {
    const { visible, x, y, texture } = this.sword
    return visible ? { x, y, texture: texture.key } : null
  }

  get size() { return this.views.size }

  nameOf(id: number) {
    return this.views.get(id)?.monster.name
  }

  hpOf(id: number) {
    return this.views.get(id)?.monster.hp
  }

  /** 保留正在播放最後一擊的首領，血量與頭頂血條同時扣除。 */
  nearbyBoss(player: Point, scroll: Point, current: number | undefined, pending: (id: number) => number) {
    for (const { monster, overkill } of this.views.values()) {
      if (!monster.boss) continue
      const continuing = current === monster.id
      if (Math.hypot(monster.x - player.x, monster.y - player.y) > (continuing ? 11 : 8)) continue
      if (!nearView(project(monster), scroll, continuing ? 0 : -28)) continue
      const hp = (overkill === undefined ? monster.hp : -overkill) + pending(monster.id)
      return { ...monster, hp: Math.max(1, Math.min(monster.maxHp, hp)) }
    }
  }

  halfWidthOf(id: number): number {
    return this.views.get(id)?.bounds.halfWidth ?? 0
  }

  contactCorrection(id: number, offset: Point) {
    const view = this.views.get(id)
    const shift = view?.offset
    return view?.sprite.contactCorrection(shift ? { x: offset.x - shift.x, y: offset.y - shift.y } : offset)
  }

  /** 僅收本幀已到接觸時間的畫面效果，傷害與音效仍由原排程處理。 */
  onMeleeContact(id: number, paint: () => void) {
    this.meleeContacts.push({ id, paint })
  }

  heightOf(id: number): number {
    return this.views.get(id)?.bounds.height ?? 0
  }

  /** 怪物最後一次看到的位置；剛被擊殺、畫面還沒更新的怪物也查得到。 */
  positionOf(id: number): Point | null {
    return this.views.get(id)?.monster ?? null
  }

  /** 怪物 id 朝世界像素座標 toward 出手（畫面還沒有這隻怪就略過）。 */
  attackToward(id: number, toward: Aim, now: number, kind: AttackKind, from?: Point) {
    const view = this.views.get(id)
    if (!view || view.strike?.start === now) return
    view.sprite.attackToward(now, toward, kind, from)
    view.strike = undefined
    const distance = reach.get(view.monster.kind)
    if (!distance || kind !== 'melee' || reducedFieldMotion()) return
    const origin = from ?? project(view.monster)
    const target = typeof toward === 'function' ? toward() : toward
    const x = target.x - origin.x, y = target.y - origin.y
    const ratio = Math.min(.35, distance / Math.max(1, Math.hypot(x, 2 * y)))
    view.strike = { start: now, x: x * ratio, y: y * ratio }
  }

  /** 每隻怪物頭上目前標的烙痕層數（怪物 id 對層數），給 E2E 觀察；沒有烙痕的不列。 */
  brands(): Readonly<Record<number, number>> {
    return Object.fromEntries([...this.views].filter(([, view]) => view.brand.visible).map(([id, view]) => [id, Number(view.brand.text.slice(brandPrefix.length))]))
  }

  frames(now: number) {
    return Object.fromEntries([...this.views].map(([id, view]) => [id, view.sprite.frame(now)]))
  }

  textures(): Readonly<Record<number, string>> {
    return Object.fromEntries([...this.views].map(([id, view]) => [id, view.sprite.texture]))
  }

  /** 每隻怪物目前的姿勢，給 E2E 觀察。 */
  poses(now: number): Readonly<Record<number, Pose>> {
    return Object.fromEntries([...this.views].map(([id, view]) => [id, view.sprite.pose(now)]))
  }

  /** 重疊時優先選取最前方的實色像素。只有留白時保留原來的小怪點擊容差。 */
  monsterAt(world: Point, isCovered: (depth: number) => boolean): number | null {
    const hits: { id: number; depth: number; sprite: ActorSprite; dx: number; dy: number; extended: boolean }[] = []
    for (const [id, view] of this.views) {
      if (view.overkill !== undefined) continue
      const at = project(view.monster)
      const { halfWidth, height } = view.bounds
      const dx = world.x - at.x - (view.offset?.x ?? 0), dy = world.y - at.y - (view.offset?.y ?? 0)
      // 站姿之外的攻擊、振翅及受擊輪廓只接受當格的實色，不能整片算進點擊框。
      // 巨蛛足間和飛龍翅下有大片留白，僅軀幹附近保留點擊容差。
      const precise = preciseSilhouettes.has(view.monster.kind)
      const extended = (precise && (Math.abs(dx) > 13 || dy > -height * .32 || dy < -height * .78)) || Math.abs(dx) > halfWidth || dy < -height || dy > feetMargin
      if (extended && !view.sprite.opaqueAt(dx, dy)) continue
      const depth = depthOf(view.monster)
      if (!isCovered(depth)) hits.push({ id, depth, sprite: view.sprite, dx, dy, extended })
    }
    if (hits.length < 2) return hits[0]?.id ?? null
    hits.sort((a, b) => b.depth - a.depth)
    return (hits.find(hit => hit.extended || hit.sprite.opaqueAt(hit.dx, hit.dy)) ?? hits[0]).id
  }

  /** 沒直接點中時的補救：小怪周圍補足最小點選範圍，重疊時選最近的一隻。 */
  monsterNear(world: Point, isCovered: (depth: number) => boolean): number | null {
    let nearest: { id: number; distance: number } | null = null
    for (const [id, view] of this.views) {
      // 巨蛛、飛龍這類大怪的留白刻意當成地面，不補範圍。
      if (view.overkill !== undefined || preciseSilhouettes.has(view.monster.kind)) continue
      const at = project(view.monster)
      const { halfWidth, height } = view.bounds
      const sideways = Math.abs(world.x - at.x - (view.offset?.x ?? 0)) - halfWidth
      const dy = world.y - at.y - (view.offset?.y ?? 0)
      const vertical = Math.max(-height - dy, dy - feetMargin)
      const spareX = Math.max(0, minTarget.width / 2 - halfWidth)
      const spareY = Math.max(0, (minTarget.height - height - feetMargin) / 2)
      if (sideways > spareX || vertical > spareY) continue
      const distance = Math.hypot(Math.max(0, sideways), Math.max(0, vertical))
      if ((!nearest || distance < nearest.distance) && !isCovered(depthOf(view.monster))) nearest = { id, distance }
    }
    return nearest?.id ?? null
  }

  /** 換地圖時清掉所有精靈：怪物 id 每張地圖各自從 1 編起，不能沿用上一張的。 */
  reset() {
    this.meleeContacts.length = 0
    for (const view of this.views.values()) this.drop(view)
    this.views.clear()
    for (const { sprite, remains } of this.fading.values()) {
      sprite?.destroy()
      remains.destroy()
    }
    this.fading.clear()
    this.debris.clear()
    this.hideTarget()
    this.hover(null)
  }

  private hideTarget() {
    this.targetBar = null
    this.targetBars.clear()
    this.targetName.setVisible(false)
    this.sword.setVisible(false)
  }

  sync(
    monsters: readonly MonsterSnapshot[], targetId: number | null, now: number, player: Point,
    pendingDamage: (id: number) => { total: number; added: number; dying: boolean },
    spells: readonly Extract<GameEvent, { type: 'monster-spell' }>[] = [],
    impacts?: ReadonlyMap<number, number>,
  ) {
    const alive = new Set(monsters.map(monster => monster.id))
    // 致命一擊或離開視野時，精靈銷毀前仍可取到最後的腳點、高度和輪廓。
    for (const { id, paint } of this.meleeContacts) if (!alive.has(id)) paint()
    for (const [id, view] of this.views) {
      if (alive.has(id)) continue
      // 核心可能已移除怪物。留住最後一幀到命中，期間不能再點選。
      // 與這次擊殺的經驗、掉落一起結算。先前在途的箭不能延後死亡。
      const { dying, added } = pendingDamage(id)
      if (dying) {
        view.overkill ??= added - view.monster.hp
        view.brand.setVisible(false)
        // 等待玩家的致命一擊抵達時，讓已起手的喪鐘騎士在最後腳點揮完。
        if (view.monster.kind === 'hunt-knell-knight' && view.sprite.hasMeleeSwing) {
          view.sprite.update(now, project(view.monster), depthOf(view.monster))
        }
        // 在途的前幾刀仍要後仰再歸位。
        view.sprite.settle(now)
        continue
      }
      // 只有實際播到擊殺才收勢。視野裁切和換圖不留殘骸。
      if (view.defeated) {
        view.aura?.destroy()
        view.brand.destroy()
        view.ring?.setVisible(false)
        view.sprite.finish(now, project(view.monster), depthOf(view.monster))
        const remains = createMonsterRemains(this.scene, view.monster, view.bounds)
        remains.setAlpha(0)
        const start = now + (view.slainFrom ? lethalPauseMs : 0)
        const burst = { monster: view.monster, height: view.bounds.height, from: view.slainFrom }
        this.fading.set(id, { sprite: view.sprite, start, remains, burst })
      } else this.drop(view)
      this.views.delete(id)
    }
    this.fadeDefeated(now, alive)
    this.debris.update(now)
    for (const monster of monsters) {
      let view = this.views.get(monster.id)
      if (view && (view.overkill !== undefined || view.sprite.creature?.kind !== monster.kind)) {
        this.drop(view)
        view = undefined
      }
      view ??= this.create(monster)
      view.overkill = undefined
      view.monster = monster
      const at = project(view.monster)
      // 傷害事件已先出手，同幀只留第一次。狀態技或無人中招仍朝施法中心動作。
      const spell = spells.find(e => e.monsterId === monster.id)
      const overhead = overheadSmashes.has(monster.kind)
      // 舉棒前搖的重擊在結算當下從下揮格接起，不退回起手。
      if (spell) this.attackToward(monster.id, project(spell.tiles?.at(-1) ?? spell.center), overhead ? now - (releaseMs - 40) : now, 'spell', at)
      const duration = impacts?.get(monster.id)
      if (duration) view.sprite.receiveImpact(now, duration)
      view.offset = lungeOffset(view, now)
      const drawnAt = view.offset ? { x: at.x + view.offset.x, y: at.y + view.offset.y } : at
      const cast = monster.casting
      const end = monster.kind === 'hellhound' && cast?.tiles.at(-1)
      const aim = end ? project(end) : overhead ? at : undefined
      const breath = aim && cast ? { toward: aim, progress: 1 - cast.remainingMs / cast.castMs } : undefined
      view.sprite.update(now, at, depthOf(view.monster), false, drawnAt, breath)
      view.aura?.update(at, now)
      view.sprite.tint(monster.statuses.map(({ kind }) => monsterStatusTints[kind]).find(color => color !== undefined) ?? null)
      const stacks = monster.statuses.find(({ kind }) => kind === 'brand')?.stacks ?? 0
      view.brand.setVisible(stacks > 0).setText(`${brandPrefix}${stacks}`).setPosition(drawnAt.x + brandMark.dx, drawnAt.y - view.bounds.height - 2).setDepth(panelDepth - 1)
    }
    // 在場者必須等本幀換好受擊或移動姿勢才取樣。
    for (const { id, paint } of this.meleeContacts) if (alive.has(id)) paint()
    this.meleeContacts.length = 0
    // 核心會在致命一擊時解除鎖定。原標籤和最後血量一起留到畫面命中。
    const prior = this.targetBar && this.views.get(this.targetBar.id)
    const target = targetId !== null ? this.views.get(targetId) : prior?.overkill !== undefined ? prior : undefined
    if (!target) {
      this.hideTarget()
      return
    }
    // 只補回尚未落下的攻擊，毒傷、反擊等其他變化仍會立即反映。
    const { monster, overkill } = target
    const hp = (overkill === undefined ? monster.hp : -overkill) + pendingDamage(monster.id).total
    this.drawTarget(monster, Math.max(1, Math.min(monster.maxHp, hp)), player)
  }

  private create(monster: MonsterSnapshot): View {
    const texture = monsterTexture(monster.kind)
    const scale = instanceScale(monster.kind, monster.id, monster.boss)
    const bounds = actorBounds(this.scene, texture, scale)
    const width = Math.min(TILE.width, Math.round(2 * bounds.halfWidth * aggressiveRing.widthRatio))
    const aura = monster.boss ? new BossAura(this.scene, bounds.halfWidth) : undefined
    const marks =
      !aura && monster.behaviour === 'aggressive'
        ? [this.scene.add.ellipse(0, 0, width, width * aggressiveRing.aspect).setStrokeStyle(aggressiveRing.thickness, aggressiveMark.ring)]
        : []
    const brand = this.scene.add.text(0, 0, '', { ...panelLayout.labelFont, color: brandMark.color, stroke: textColors.outline, strokeThickness: 3 }).setOrigin(0, 1).setVisible(false)
    const view = { ring: marks[0], sprite: new ActorSprite(this.scene, texture, marks, scale, new CreatureMotion(monster.kind, monster.id)), aura, brand, bounds, monster }
    const id = view.sprite.creature.form
    if (id) view.sprite.equipVisual(monster.kind, texture, { id, shield: false, weapon: null, ember: false })
    this.views.set(monster.id, view)
    return view
  }

  private drop(view: View) {
    view.aura?.destroy()
    view.sprite.destroy()
    view.brand.destroy()
  }

  private drawTarget(monster: MonsterSnapshot, hp: number, player: Point) {
    this.targetBar = { id: monster.id, hp, name: monster.name }
    this.targetBars.clear()
    this.targetName.setVisible(true)
    const at = labelPoint(monster, player)
    const height = this.heightOf(monster.id)
    const top = at.y - height - targetBar.gap
    this.targetBars.fillStyle(palette.barBackground).fillRect(at.x - targetBar.width / 2, top, targetBar.width, targetBar.height)
    this.targetBars
      .fillStyle(palette.hpFill)
      .fillRect(at.x - targetBar.width / 2, top, (targetBar.width * hp) / monster.maxHp, targetBar.height)
    this.writeName(this.targetName, monster, at.x, top - 2)
    this.drawSword(monster, at, top, height, player)
  }

  private drawSword(monster: MonsterSnapshot, at: Point, top: number, height: number, player: Point) {
    const { scrollX, scrollY } = this.scene.cameras.main
    const foot = project(monster)
    const halfWidth = this.halfWidthOf(monster.id)
    if (foot.x + halfWidth < scrollX || foot.x - halfWidth > scrollX + VIEW.width ||
        foot.y < scrollY || foot.y - height > scrollY + panelLayout.top) {
      this.sword.setVisible(false)
      return
    }

    // 以縮放前的畫布座標避開邊緣、首領提示和小地圖。名條右方留出烙痕的位置。
    const edge = Math.max(this.targetName.width / 2, targetBar.width / 2)
    const left = at.x - scrollX - edge - swordMargin
    const right = at.x - scrollX + Math.max(edge, 42) + swordMargin
    const fits = (x: number) => x >= swordMargin && x <= VIEW.width - swordMargin
    const row = (x: number) => Math.max(top - scrollY - 10, swordMargin + (Math.abs(x - VIEW.width / 2) < 180 ? 30 : 2))
    const preferLeft = at.x < project(player).x
    let x = (preferLeft && fits(left)) || !fits(right) ? left : right
    const panels = x > VIEW.width / 2 ? this.cornerBounds?.() : undefined
    if (panels?.length) {
      const blocked = (x: number) => panels.some(box =>
        x + swordMargin > box.left && x - swordMargin < box.right &&
        row(x) + swordMargin > box.top && row(x) - swordMargin < box.bottom)
      if (blocked(x)) {
        const other = x === left ? right : left
        // 兩側都受擋時，將劍移到右上資訊區左緣之外。
        x = fits(other) && !blocked(other) ? other : Math.min(...panels.map(box => box.left)) - swordMargin
      }
    }
    const y = row(x) + scrollY
    x += scrollX
    const angle = Math.atan2(foot.y - height / 2 - y, foot.x - x) - 3 * Math.PI / 4
    this.targetBars.fillStyle(0x180f09, .85).fillCircle(x, y, swordRadius)
    this.sword.setPosition(x, y).setRotation(angle).setVisible(true)
  }
}
