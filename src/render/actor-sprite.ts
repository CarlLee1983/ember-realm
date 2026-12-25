import { profiles } from '../data/impact-profiles'
import { drawWardenBlade } from './warden-blade'
import type Phaser from 'phaser'
import { knellFrame } from './knell-motion'
import { drawKnellLight } from './knell-light'
import { createActorShadow } from './actor-shadow'
import type { Gait } from './creature-gaits'
import type { Point } from '../core/map'
import { reducedFieldMotion } from './field-motion'
import { actorAlphaThreshold, feetOrigin } from './actor-bounds'
import { CreatureMotion, hoverFrame } from './creature-motion'
import { TILE } from './iso'
import { fullFrameImage, fullFrameIndex, fullFrameKey, fullFrameRegion, reactionImage } from './full-frames'
import { flightMs } from './projectile'
import { HitFeel } from './hit-feel'
import { attackMs, contactMs, releaseMs, poseTime, maxFrameMs } from './frame-clock'

export type Pose = 'idle' | 'move' | 'attack'
export type AttackKind = 'melee' | 'arrow' | 'spell'
type Appearance = NonNullable<Parameters<typeof fullFrameKey>[1]>
export type Aim = Point | (() => Point)
interface Attack {
  toward: Aim
  kind: AttackKind
  start: number
  contactAt: number
  presentedAt?: number
  /** 這一招已經停過出手者。 */
  paused?: true
  texture: string
  appearance?: Appearance
}

// 短暫保留步態，避免核心在兩步之間停頓時閃回站姿。
const moveHoldMs = 140
let nextSurface = 0

/** 每位角色只保存當前一格。Phaser.CANVAS 直接讀取畫布，毋須上傳紋理。 */
export class FrameDisplay {
  private surface?: Phaser.Textures.CanvasTexture
  private sheet?: string
  private sourceSheet?: string
  private index = -1
  private reactionFrame: 0 | 1 | null = null
  private highlight = 0
  private revision = 0
  private readonly shadow: ReturnType<typeof createActorShadow>

  constructor(private readonly image: Phaser.GameObjects.Image, private readonly scale: number) {
    this.shadow = createActorShadow(image)
    image.once('destroy', () => this.destroy())
  }

  show(rest: string, sheet: string | undefined, index: number, impact: 0 | 1 | 'committed' | null = null, reduced = false) {
    const { image } = this
    const reaction = impact === 'committed' ? null : impact
    const strip = sheet && reaction !== null ? reactionImage(sheet) : undefined
    const reactionFrame = strip ? reaction : null
    // 未解碼時停在實際顯示的步態，已起手的攻擊則繼續換格。
    if (reaction !== null && !strip && sheet && sheet === this.sheet) index = this.index
    const highlight = impact !== null && !strip ? (reduced ? .10 : .22) : 0
    const sameFrame = sheet && sheet === this.sheet && this.index === index &&
      this.reactionFrame === reactionFrame && this.highlight === highlight
    // 高解析度原畫可直接沿用；備援圖在重新進場後可能已升級。
    if (sameFrame && this.sourceSheet !== sheet) return true
    const source = strip ?? (sheet && fullFrameImage(sheet))
    if (!source) {
      if (image.texture.key !== rest) {
        image.setTexture(rest).setOrigin(0.5, feetOrigin).setScale(this.scale)
        this.revision++
      }
      this.sheet = undefined
      return false
    }
    const sourceSheet = source.sourceSheet ?? sheet
    if (sameFrame && sourceSheet === this.sourceSheet) return true
    const { x, y, width, height, originX, originY } = strip
      ? { x: reactionFrame === 1 ? strip.width / 2 : 0, y: 0, width: strip.width / 2, height: strip.height,
          originX: strip.width / 4, originY: strip.height * 7 / 8 }
      : fullFrameRegion(source, index)
    if (this.surface && (this.surface.canvas.width !== width || this.surface.canvas.height !== height)) this.destroy()
    this.surface ??= image.scene.textures.createCanvas('actor-motion-' + ++nextSurface, width, height)!
    const ctx = this.surface.getContext()
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(source, x, y, width, height, 0, 0, width, height)
    if (sheet) drawWardenBlade(ctx, sheet, reactionFrame === null ? index : 16 + reactionFrame, width)
    if (image.texture !== this.surface || sourceSheet !== this.sourceSheet) {
      image.setTexture(this.surface.key).setOrigin(originX / width, originY / height).setScale(sourceSheet === sheet ? this.scale : this.scale / 2)
    }
    if (highlight) {
      ctx.save()
      ctx.globalCompositeOperation = 'source-atop'
      ctx.fillStyle = 'rgba(255,208,142,' + highlight + ')'
      ctx.fillRect(0, 0, width, height)
      ctx.restore()
    }
    this.revision++
    this.highlight = highlight
    this.reactionFrame = reactionFrame
    this.index = index
    this.sheet = sheet
    this.sourceSheet = sourceSheet
    return true
  }

  project(at: Point, gait: Gait) {
    this.shadow.update(at, gait, this.revision)
  }

  fade(alpha: number) {
    this.shadow.fade(alpha)
  }

  get shownIndex() { return this.index }
  /** 畫布內容換過幾次。 */
  get drawn() { return this.revision }
  get shownReaction() { return this.reactionFrame }

  frame(elapsed?: number, kind?: AttackKind, weapon?: string | null, contactAt?: number) {
    if (!this.surface || !this.sheet || !this.sourceSheet || this.image.texture !== this.surface) return null
    return {
      shadow: this.shadow.report(), reactionFrame: this.reactionFrame, canvas: this.surface.canvas, origin: this.image.displayOriginY, scale: this.image.scaleY,
      weapon, contactAt, poseTime: elapsed === undefined || !contactAt ? undefined : poseTime(elapsed, contactAt, kind),
      flipX: this.image.flipX, elapsed, kind, index: this.index, sheet: this.sheet, sourceSheet: this.sourceSheet,
    }
  }

  destroy() {
    if (this.surface) this.image.scene.textures.remove(this.surface.key)
    this.surface = undefined
    this.sourceSheet = undefined
    this.sheet = undefined
  }
}

/** 投影、選取圈和圖像共用腳點。實體按所在格排序，投影留在地面層。 */
export class ActorSprite {
  readonly container: Phaser.GameObjects.Container
  private readonly image: Phaser.GameObjects.Image
  private last: Point | null = null
  private movingUntil = 0
  private walked = 0
  private attack?: Attack
  private impact?: {
    start: number
    duration: number
    frame: 0 | 1 | null
    sampledAt?: number
  }
  private appearance?: Appearance
  private readonly feel = new HitFeel()
  private sink = 0
  private readonly display: FrameDisplay
  private rear = false
  private lights?: ReturnType<ActorSprite['createLights']>

  constructor(
    scene: Phaser.Scene,
    private restTexture: string,
    underlay: readonly Phaser.GameObjects.GameObject[] = [],
    baseScale = 0.64,
    public creature = new CreatureMotion('hero-warden', 0),
  ) {
    this.image = scene.add.image(0, 0, restTexture).setOrigin(0.5, feetOrigin).setScale(baseScale)
    this.container = scene.add.container(0, 0, [...underlay, this.image])
    this.display = new FrameDisplay(this.image, baseScale)
  }

  resetMotion() {
    this.feel.clear()
    this.impact = undefined
    this.last = null
    this.rear = false
    this.image.setFlipX(false)
    this.movingUntil = this.walked = 0
    this.attack = undefined
  }

  /** 每幀呼叫：at 是腳底的世界像素座標。 */
  update(now: number, at: Point, depth: number, dashed = false, drawnAt = at, breath?: { toward: Point; progress: number }) {
    const { last } = this
    if (this.attackElapsed(now) === undefined) this.attack = undefined
    if (last && (last.x !== at.x || last.y !== at.y)) {
      if (!this.reactionMs(now)) this.impact = undefined
      const dx = at.x - last.x, dy = at.y - last.y
      const distance = Math.hypot(dx * 2 / TILE.width, dy * 2 / TILE.height) / Math.SQRT2
      if (distance > 2) {
        this.walked = this.movingUntil = 0
        // 步影等同圖突進仍會播出原攻擊的命中特效，保留尚未出現的接觸格。
        const inWindup = dashed && this.attack && this.attack.presentedAt === undefined
        if (!inWindup && this.attack?.start !== now) {
          const freshImpact = this.impact?.start === now ? this.impact : undefined
          this.resetMotion()
          this.impact = freshImpact
        }
      } else {
        this.walked = this.steps(now) + distance
        this.movingUntil = now + moveHoldMs
        // 即使本幀跨過整個命中窗口，也先呈現接觸，再讓走位打斷收勢。
        if (this.attack?.presentedAt !== undefined && this.appearance) this.attack = undefined
        if (!this.attack) this.face(dx, dy)
      }
    }
    // 火道在出招時已固定嘴尖偏移。追擊中重新瞄準會讓嘴翻到火道另一側。
    const fixedJet = this.creature.kind === 'hellhound' && this.attack?.kind === 'spell' && !reducedFieldMotion()
    if (this.attack && this.attack.presentedAt === undefined && !fixedJet) this.aimAt(this.attack.toward, at)
    this.last = at
    this.container.setPosition(drawnAt.x, drawnAt.y).setDepth(depth)
    if (breath) this.aimAt(breath.toward, at)
    if (!this.feel.frozen(now)) this.applyPose(now, breath?.progress)
    this.settle(now)
    this.display.project(drawnAt, this.creature.gait)
  }

  /** 給牆後剪影：目前畫著的圖。 */
  get figure() {
    return { container: this.container, image: this.image, revision: this.display.drawn }
  }

  /** 紋理鍵保留角色身分，當前實際畫面由 frame 回報。 */
  get texture(): string {
    return this.attack?.texture ?? this.restTexture
  }

  private pixels(x: number, y: number, width: number, height: number) {
    const source = this.image.texture.getSourceImage() as HTMLCanvasElement | HTMLImageElement
    if ('getContext' in source) return source.getContext('2d')!.getImageData(x, y, width, height).data
    // 圖集未解碼時顯示底圖，只取需要的區域。
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(source, x, y, width, height, 0, 0, width, height)
    return ctx.getImageData(0, 0, width, height).data
  }

  /** 點選時先檢查當前畫格的範圍，腳點外的透明留白不攔截點擊。 */
  opaqueAt(dx: number, dy: number) {
    const image = this.image
    const x = Math.floor(image.displayOriginX + (image.flipX ? -dx : dx) / image.scaleX)
    const y = Math.floor(image.displayOriginY + dy / image.scaleY)
    if (!(x >= 0 && y >= 0 && x < image.width && y < image.height)) return false
    return this.pixels(x, y, 1, 1)[3] >= actorAlphaThreshold
  }

  /** 近戰接觸當下只讀一次局部輪廓。原點透明時，將接觸點移到距它最近的實色像素中心。 */
  contactCorrection(offset: Point): Point | undefined {
    const image = this.image
    const sx = image.flipX ? -image.scaleX : image.scaleX
    const sy = image.scaleY
    const x = image.displayOriginX + offset.x / sx, y = image.displayOriginY + offset.y / sy
    const radius = 32
    const left = Math.max(0, Math.floor(x) - radius), top = Math.max(0, Math.floor(y) - radius)
    const width = Math.min(image.width, Math.floor(x) + radius + 1) - left
    const height = Math.min(image.height, Math.floor(y) + radius + 1) - top
    if (width <= 0 || height <= 0) return
    const data = this.pixels(left, top, width, height)
    if (data[((Math.floor(y) - top) * width + Math.floor(x) - left) * 4 + 3] >= actorAlphaThreshold) return
    let best = Infinity, correction: Point | undefined
    for (let i = 0; i < width * height; i++) {
      if (data[i * 4 + 3] < actorAlphaThreshold) continue
      const dx = (left + i % width + .5 - x) * sx
      const dy = (top + Math.floor(i / width) + .5 - y) * sy
      const distance = dx * dx + dy * dy
      if (distance < best) {
        best = distance
        correction = { x: dx, y: dy }
      }
    }
    return correction
  }

  get attackHeadroom(): number {
    // 126 像素腳點、0.64 倍玩家比例，保留 2 像素間距。
    return 25
  }

  // 保留最後的朝向，定在受擊原畫，避免收勢時又站起來。
  finish(now: number, at: Point, depth: number) {
    this.attack = undefined
    this.receiveImpact(now, 210)
    this.update(now, at, depth)
  }

  fade(alpha: number, sink: number) {
    this.container.setAlpha(alpha)
    this.sink = sink
    this.image.y = sink
    this.lights?.move(this.image.x, sink)
    this.display.fade(alpha)
  }

  /** 命中當下停住姿勢。 */
  hold(now: number, ms: number) {
    this.feel.pause(now, ms)
  }

  /** 出手者每一招只停一次，多目標與多段不累加；停住中打到致命目標才延長。 */
  holdSwing(now: number, ms: number) {
    if (!this.attack) return
    if (this.attack.paused) return this.feel.extend(now, ms)
    this.attack.paused = true
    this.hold(now, ms)
  }

  /** 後仰只偏移圖像，容器仍停在腳點。 */
  recoil(now: number, from: Point, to: Point, distance: number) {
    this.feel.recoil(now, from, to, distance)
  }

  /** 每幀套用後仰偏移。收勢中的怪物不再 update，由外部逐幀呼叫。 */
  settle(now: number) {
    const { x, y } = this.feel.offset(now)
    this.image.x = x
    this.image.y = this.sink + y
    this.lights?.move(x, this.sink + y)
  }

  receiveImpact(now: number, durationMs: number) {
    this.impact = { start: now, duration: durationMs, frame: null }
  }

  private reactionMs(now: number) {
    return this.impact ? Math.max(0, this.impact.duration - (now - this.impact.start)) : 0
  }

  frame(now: number) {
    const frame = this.display.frame(this.attackElapsed(now), this.attack?.kind, (this.attack?.appearance ?? this.appearance)?.weapon, this.attack?.contactAt)
    return frame && { ...frame, reactionMs: this.reactionMs(now) }
  }

  equipVisual(kind: string, texture: string, appearance: Appearance) {
    if (this.creature.kind !== kind) {
      this.resetMotion()
      this.creature = new CreatureMotion(kind, 0)
    }
    const prior = this.appearance
    if (texture !== this.restTexture || prior?.id !== appearance.id || prior.weapon !== appearance.weapon ||
        prior.shield !== appearance.shield || prior.ember !== appearance.ember) {
      const front = fullFrameKey(texture, appearance)
      const back = fullFrameKey(texture, appearance, undefined, true)
      if (front) fullFrameImage(front)
      if (back && back !== front) fullFrameImage(back)
    }
    this.restTexture = texture
    this.appearance = appearance
  }

  private steps(now: number) {
    return now < this.movingUntil ? this.walked : 0
  }

  private attackElapsed(now: number) {
    if (!this.attack) return undefined
    const elapsed = now - this.attack.start
    return poseTime(elapsed, this.attack.contactAt, this.attack.kind) < attackMs ? elapsed : undefined
  }

  tint(color: number | null) {
    if (color === null) this.image.clearTint()
    else this.image.setTint(color)
  }

  private face(x: number, y: number) {
    const length = Math.hypot(x, y)
    if (!length) return
    if (x) this.image.setFlipX(x > 0)
    this.rear = y / length < -0.35
  }

  private aimAt(toward: Aim, from: Point) {
    const target = typeof toward === 'function' ? toward() : toward
    // 正上或正下的吐息使用朝左的原畫，與氣流起點一致。
    if ((this.creature.kind === 'rift-drake' || this.creature.kind === 'hellhound') && target.x === from.x) this.image.setFlipX(false)
    this.face(target.x - from.x, target.y - from.y)
  }

  attackLook() {
    return { texture: this.restTexture, appearance: this.appearance }
  }

  /** 同一招多目標時保留第一個目標的方向。攻擊結束前，走位不覆蓋出手朝向。 */
  attackToward(now: number, toward: Aim, kind: AttackKind = 'melee', from = this.last, contactAt = kind === 'melee' ? contactMs : releaseMs, look = this.attackLook()) {
    if (!from || this.attack?.start === now) return
    if (!this.reactionMs(now)) this.impact = undefined
    this.aimAt(toward, from)
    this.attack = { start: now, kind, toward, contactAt, ...look }
  }

  // 包含長幀跨過收勢、尚待 update 清掉最後一格的情況。
  get hasMeleeSwing() {
    return this.attack?.kind === 'melee'
  }

  pose(now: number): Pose {
    if (this.attackElapsed(now) !== undefined) return 'attack'
    return now < this.movingUntil ? 'move' : 'idle'
  }

  destroy() {
    this.container.destroy()
  }

  private impactPose(now: number, sheet?: string) {
    const { attack, impact } = this
    if (!impact) return null
    const age = now - impact.start
    const active = age < impact.duration
    // 首格最多等兩個長幀，若真的播出，再留下一幀補收勢。硬直計時不受繪圖影響。
    const deadline = Math.max(impact.start + impact.duration + 2 * maxFrameMs,
      (impact.sampledAt ?? impact.start) + maxFrameMs)
    if (!active && (now > deadline || (impact.frame === 1 && impact.sampledAt !== now) ||
        !sheet || !reactionImage(sheet))) {
      this.impact = undefined
      return null
    }
    // 最後揮落與實際接觸必須保留，重繪同一時刻也不搶走第 13 格。
    if (attack && (attack.presentedAt === now ||
        (attack.presentedAt === undefined && attack.start + attack.contactAt - now <= 55))) {
      return active ? 'committed' : null
    }
    if (impact.sampledAt === now) return impact.frame
    // 肉身陷入較久，硬石迅速回穩，金屬略有回彈。只調兩格原畫的分配。
    const body = profiles[this.creature.kind]?.body
    const hold = body === 'flesh' || body === 'fur' ? .75
      : body === 'stone' ? .30 : body === 'metal' ? .45 : .60
    return impact.frame === null || age < impact.duration * hold ? 0 : 1
  }

  private applyPose(now: number, charge?: number) {
    const { attack } = this
    const elapsed = this.attackElapsed(now)
    const time = attack && elapsed !== undefined ? poseTime(elapsed, attack.contactAt, attack.kind) : undefined
    const sheet = fullFrameKey(this.texture, attack?.appearance ?? this.appearance, attack?.kind, this.rear)
    const contact = attack && attack.presentedAt === undefined && now - attack.start >= attack.contactAt
    const knell = sheet === 'frames/forms/knell-knight' || sheet === 'frames/forms/knell-knight-rear'
    const walked = this.steps(now)
    const reduced = reducedFieldMotion()
    let index = contact || attack?.presentedAt === now ? 13 : !attack && !walked
      ? hoverFrame(this.creature.form ?? this.creature.kind, now, this.creature.instance, reduced)
      : fullFrameIndex(this.creature.gait, walked, time, attack?.kind, reduced)
    // 長幀補畫接觸時，從看見第 13 格才開始退火，不延長攻擊本身。
    const swingMs = knell && !reduced && attack?.kind === 'melee' && elapsed !== undefined
      ? attack.presentedAt === undefined ? Math.min(0, elapsed - attack.contactAt) : now - attack.presentedAt
      : undefined
    if (swingMs !== undefined) index = knellFrame(swingMs, attack?.contactAt)
    // 地獄犬的 9～11 格是吸氣、抬頭。噴火期間保持嘴張開，側移落空時也播完。
    if (!reduced && charge !== undefined) index = charge < .35 ? 9 : charge < .7 ? 10 : 11
    if (!reduced && this.creature.kind === 'hellhound' && attack?.kind === 'spell' && time !== undefined) {
      index = time < releaseMs - 50 ? 11 : time < releaseMs ? 12 : time < releaseMs + flightMs || contact ? 13 : 14
    }
    const reaction = this.impactPose(now, sheet)
    const shown = this.display.show(this.texture, sheet, index, reaction, reduced)
    if (shown && contact) attack.presentedAt = now
    const displayedReaction = shown ? this.display.shownReaction : null
    if (this.impact && displayedReaction !== null) {
      this.impact.frame = displayedReaction
      this.impact.sampledAt = now
    }
    if (knell && shown) {
      this.lights ??= this.createLights()
      // 16、17 僅用來查光位，角色圖集仍維持原本 16 格。
      const lightIndex = displayedReaction === null ? this.display.shownIndex : 16 + displayedReaction
      this.lights.show(lightIndex,this.rear,now,reduced,lightIndex === index ? swingMs : undefined)
    } else if (this.lights) {
      this.lights.destroy()
      this.lights = undefined
    }
  }

  private createLights() {
    const { image, container } = this
    const { scene } = image
    const width = 320, height = 288
    const layers = (['back','front'] as const).map(layer => {
      const surface = scene.textures.createCanvas('knell-light-' + ++nextSurface,width,height)!
      const light = scene.add.image(0,0,surface.key).setOrigin(.5,7/8).setBlendMode('ADD')
      light.once('destroy', () => scene.textures.remove(surface.key))
      if (layer === 'back') container.addAt(light,container.getIndex(image))
      else container.add(light)
      return { light, layer, ctx: surface.getContext() }
    })
    let previous = ''
    return {
      show(index:number,rear:boolean,now:number,reduced:boolean,swingMs?:number) {
        // 光層與姿勢同步換格，只有緩慢明暗變化時降低重畫頻率。
        const sweeping = swingMs !== undefined && swingMs >= -95 && swingMs <= 100
        const key = [index,rear,reduced ? 'still' : sweeping ? 's'+swingMs : Math.floor(now/80)].join('/')
        for (const { light, layer, ctx } of layers) {
          light.setScale(image.displayWidth/width).setFlipX(image.flipX)
          if (previous === key) continue
          ctx.clearRect(0,0,width,height)
          drawKnellLight(ctx,{index,rear,now,reduced,width,height,layer,swingMs:swingMs ?? null})
        }
        previous = key
      },
      move(x: number, y: number) {
        for (const { light } of layers) {
          light.x = x
          light.y = y
        }
      },
      destroy() {
        for (const { light } of layers) light.destroy()
      },
    }
  }
}
