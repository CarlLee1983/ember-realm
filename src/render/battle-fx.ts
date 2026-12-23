import type Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import { levelAt, totalExperience } from '../core/experience'
import type { ImpactEvent } from '../core/hit-reactions'
import type { Snapshot } from '../core/game'
import type { Point } from '../core/map'
import type { Skills, SkillDef } from '../data/skills'
import { targetsEnemySpell } from '../core/skills'
import { danceBladeTexture, type DanceTrail } from './dance-blade'
import { reducedFieldMotion } from './field-motion'
import { flightSpellTexture } from './flight-spell'
import { castSites, monsterSite } from './cast-targets'
import { arrowFlightMs, bowString, flightMs, flyProjectile } from './projectile'
import { contactMs, maxFrameMs, releaseMs } from './frame-clock'
import { arrowHitArt, arrowHitTexture, arrowTrailStage, flightArrowSize, flightArrowTexture } from './flight-arrow'
import { project } from './iso'
import { enemyArt, enemySpell } from './enemy-spell'
import { enemyCast, lineContactMs, paintJet, type Jet } from './enemy-cast'
import { actorHeadPadding } from './actor-bounds'
import { nearView } from './actor-window'
import { isTravel, travelTexture } from './travel-fx'
import { panelDepth } from './theme'

// 飛行物的命中與連帶結果共用一個時間，直到放弦那幀才固定。
interface Arrival { ms: number; released?: boolean }
export type Delay = number | Arrival

function released(delay: Delay) {
  return typeof delay !== 'number' && delay.released
}

function milliseconds(delay: Delay) {
  return typeof delay === 'number' ? delay : delay.ms
}

interface ActiveEffect {
  player: boolean
  key: string
  delay: Delay
  jet?: Jet & { start: number; duration: number }
}

interface Pending {
  delay: Delay
  queued: number
  run: () => void
  player: boolean
  swingMonsterId?: number
  hit?: { id: number; damage: number }
  result?: GameEvent
}

export interface BattleFxReport {
  readonly active: readonly string[]
  readonly visible: readonly string[]
  readonly recent: readonly string[]
}

/** 效果只活在當前地圖，包含延遲播放中的飛行物和命中火星。 */
export class BattleFx {
  private readonly active = new Map<Phaser.GameObjects.Image, ActiveEffect>()
  private readonly recent: string[] = []

  private clock = 0
  private scroll?: Point
  private readonly pending = new Set<Pending>()
  private previous?: Snapshot
  private departedFrom?: Snapshot
  private readonly arrivals = new Map<GameEvent, Arrival>()
  private readonly delays = new Map<GameEvent, number>()
  private readonly departed = new Set<GameEvent>()
  private readonly strokes = new Map<GameEvent, { wait: number; contactAt: number; aim?: () => Point; pierceImpact?: Arrival; spell?: boolean; blade?: DanceTrail }>()
  private readonly swings = new Set<string>()
  private nextStrokeAt = 0

  constructor(private readonly scene: Phaser.Scene, private readonly skills: Skills,
    private readonly fallbackSite?: (id: number, snapshot: Snapshot) => Point | undefined,
    private readonly receiveImpact?: (event: ImpactEvent, lethal: boolean) => void,
    private readonly monsterHeight?: (id: number) => number) {
    scene.events.once('shutdown', () => this.clear())
  }

  /** 怪物取等比縮放後的軀幹中點，玩家和同伴沿用原高度。 */
  private chestHeight(monsterId?: number) {
    const height = monsterId === undefined ? 0 : this.monsterHeight?.(monsterId)
    return height ? Math.floor((height - actorHeadPadding) / 2) : 21
  }

  chest(at: Point, monsterId?: number): Point {
    return { x: at.x, y: at.y - this.chestHeight(monsterId) }
  }

  report(travel?: string): BattleFxReport {
    const images = [...this.active]
    const halo = travel ? [travel] : []
    return {
      active: images.map(([, effect]) => effect.key).concat(halo),
      visible: images.filter(([image]) => image.alpha > 0).map(([, effect]) => effect.key).concat(halo),
      recent: [...this.recent],
    }
  }

  /** 與角色共用場景時間。換圖或死亡清空排程，變身保留已放出的飛行物。 */
  after(delay: Delay, run: () => void, owner: Pick<Pending, 'player' | 'hit' | 'result' | 'swingMonsterId'>) {
    if (milliseconds(delay) <= 0) run()
    else this.pending.add({ delay, queued: this.clock, run, ...owner })
  }

  /** kill() 在 killed 後依序發任務、首領、經驗與掉落事件。只等這一擊的結算。 */
  present(events: readonly GameEvent[], hpOf: (id: number) => number | undefined, show: (event: GameEvent, repeatedLevel: boolean) => void) {
    let killingHit: ReturnType<BattleFx['pendingDamage']> | undefined
    for (const [index, event] of events.entries()) {
      // gainExperience 連續發出同筆獎勵的各級事件。分開的擊殺即使同幀，也各自在命中時慶祝。
      const repeatedLevel = event.type === 'level-up' && events[index - 1]?.type === 'level-up'
      if (event.type === 'killed') {
        const hit = this.pendingDamage(event.monsterId)
        const hp = hpOf(event.monsterId)
        // 視圖尚未建立時，只認緊接在同一目標穿透命中後的死亡，避免借用別支在途箭的時間。
        const attack = events[index - 1]
        const pierced = attack?.type === 'attack' && attack.hit && attack.target.kind === 'monster' &&
          attack.target.id === event.monsterId && this.stroke(attack)?.pierceImpact === hit.delay
        const lethal = hp !== undefined ? hit.added >= hp : pierced && hit.added > 0
        killingHit = lethal ? hit : undefined
      } else if (killingHit && !['quest-progress', 'save-due', 'boss-killed', 'exp-gained', 'level-up', 'level-cap-reached', 'loot-dropped', 'loot-bagged'].includes(event.type)) {
        killingHit = undefined
      }
      // 睡眠可能在飛行途中被另一擊解除，結束訊息不能跑到生效訊息之前。
      if (event.type === 'status-ended' && event.target.kind === 'monster') {
        for (const { result, delay } of this.pending) {
          if (result?.type === 'status-applied' && result.target.kind === 'monster' &&
              result.target.id === event.target.id && result.status === event.status && typeof delay !== 'number') {
            this.arrivals.set(event, delay)
          }
        }
      }
      const reveal = () => {
        // 與收勢同步，致命反擊立即取消揮刀，在途攻擊則等擊殺實際呈現。
        if (event.type === 'killed' && this.onCurrentMap(event)) {
          for (const effect of this.pending) {
            if (effect.swingMonsterId === event.monsterId) this.pending.delete(effect)
          }
        }
        show(event, repeatedLevel)
      }
      const statusArrival = event.type === 'status-applied' || event.type === 'status-ended' ? this.arrivals.get(event) : undefined
      if (statusArrival) {
        this.after(statusArrival, reveal, { player: true, result: event })
      } else if (killingHit) {
        this.after(killingHit.delay, reveal, { player: killingHit.player, result: event })
      } else reveal()
    }
    if (events.some(event => event.type === 'killed')) this.flushMonsterSwings()
  }

  // 先呈現到期的擊殺；若本幀另有擊殺，等 present 判定是否需等致命一擊抵達。
  private flushMonsterSwings() {
    for (const effect of this.pending) {
      if (effect.swingMonsterId === undefined || this.clock < effect.queued + milliseconds(effect.delay)) continue
      this.pending.delete(effect)
      effect.run()
    }
  }

  pendingDamage(id: number) {
    let total = 0, added = 0, delay: Delay = 0
    let dying = false, player = false
    for (const { hit, queued, delay: contact, result, player: byPlayer } of this.pending) {
      if (result?.type === 'killed' && result.monsterId === id) dying = true
      if (hit?.id !== id) continue
      total += hit.damage
      if (queued === this.clock) {
        added += hit.damage
        // 核心在致命一擊後立刻發 killed。依事件順序取最後一擊的出手者與時間。
        delay = contact
        player = byPlayer
      }
    }
    return { total, added, delay, player, dying }
  }

  /** 這一下是否致命：同一幀、同一抵達時間另排了這隻怪的擊殺揭露。 */
  private slays(target: Extract<GameEvent, { type: 'attack' }>['target'], delay: Delay, queued: number) {
    if (target.kind !== 'monster') return false
    for (const effect of this.pending) {
      if (effect.result?.type === 'killed' && effect.result.monsterId === target.id &&
          effect.delay === delay && effect.queued === queued) return true
    }
    return false
  }

  /** 核心已入袋，但命中動畫尚未抵達的道具數量。 */
  pendingBagged(itemId: string): number {
    let quantity = 0
    for (const { result } of this.pending) {
      if (result?.type === 'loot-bagged' && result.loot.kind === 'item' && result.loot.itemId === itemId) quantity += result.loot.quantity
    }
    return quantity
  }

  /** 命中前只隱藏本次新加的狀態，原本已生效的染色持續顯示。 */
  visibleMonsters(monsters: Snapshot['monsters']): Snapshot['monsters'] {
    let visible = monsters
    for (const { result } of this.pending) {
      if (result?.type !== 'status-applied' || result.target.kind !== 'monster') continue
      const id = result.target.id
      visible = visible.map(m => m.id !== id ? m : { ...m, statuses: m.statuses.filter(s => s.kind !== result.status) })
    }
    return visible
  }

  visibleItems(items: Snapshot['groundItems']) {
    if (!this.pending.size || !items.length) return items
    const hidden = new Set<number>()
    for (const { result } of this.pending) if (result?.type === 'loot-dropped') hidden.add(result.groundItemId)
    return hidden.size ? items.filter(item => !hidden.has(item.id)) : items
  }

  /** 只保留待播獎勵的經驗、等級與首領狀態。其他數值仍來自本幀，操作用的快照不變。 */
  hudSnapshot(now: Snapshot): Snapshot {
    let { character, bosses } = now
    let pendingExp = 0
    for (const { result } of this.pending) {
      if (result?.type === 'exp-gained') pendingExp += result.amount
      if (result?.type === 'boss-killed') {
        bosses = bosses.map(b => b.id === result.spawnId ? { ...b, state: 'available', remainingMs: 0 } : b)
      }
    }
    if (pendingExp && character) {
      // 只扣回尚未命中的經驗。接連擊殺時，先到的箭即可更新進度，跨級也沿用核心曲線。
      const total = totalExperience(character.level, character.exp)
      character = { ...character, ...levelAt(Math.max(0, total - pendingExp)) }
    }
    return character === now.character && bosses === now.bosses ? now : { ...now, character, bosses }
  }

  private clear(playerOnly = false) {
    for (const effect of this.pending) if (!playerOnly || (effect.player && !released(effect.delay))) this.pending.delete(effect)
    for (const [image, { player, delay }] of this.active) {
      if (playerOnly && (!player || released(delay))) continue
      this.scene.tweens.killTweensOf(image)
      this.active.delete(image)
      image.destroy()
    }
    if (!playerOnly) this.recent.length = 0
  }

  play(key: string, at: Point, size: number, duration: number, options: {
    player?: boolean; delay?: Delay; angle?: number; turn?: number; alpha?: number; to?: Point; rise?: number
    arrow?: 'normal' | 'cinder'
    spell?: string
    jet?: Jet
    blade?: DanceTrail
    projectile?: boolean
    /** 抵達時間。放弦後才知道距離的箭以它決定飛多久。 */
    until?: Delay
    place?: () => { at: Point; to?: Point; angle?: number }
  } = {}) {
    if (this.scroll && !options.place && !nearView(at, this.scroll) && !(options.to && nearView(options.to, this.scroll))) return
    const { spell, blade } = options
    const frameKey = (frame: number) => {
      if (blade) return danceBladeTexture(this.scene, blade, frame)
      if (spell) return flightSpellTexture(this.scene, spell, frame)
      if (key === arrowHitArt) return arrowHitTexture(this.scene)
      return options.arrow ? flightArrowTexture(this.scene, options.arrow === 'cinder', frame) : key
    }
    const texture = frameKey(0)
    if (!this.scene.textures.exists(texture)) return
    const image = this.scene.add.image(at.x, at.y, texture).setDepth(panelDepth - 2)
    const { angle = 0, turn = 0, delay = 0, alpha = 0.8, rise = 0 } = options
    const height = blade === 'step' ? 56 : size
    image.setScale(size / image.width, height / image.width).setRotation(angle).setAlpha(delay ? 0 : alpha)
    const effect: ActiveEffect = { player: !!options.player, key, delay }
    this.active.set(image, effect)
    this.recent.push(key)
    if (this.recent.length > 32) this.recent.shift()
    if (options.jet) {
      effect.jet = { ...options.jet, start: this.clock + milliseconds(delay), duration }
      return
    }
    const queued = this.clock
    const { until } = options
    this.after(delay, () => {
      // 先建立隱藏的圖像，顯示當幀才定下出發點和方向，之後不再跟著出手者移動。
      const place = options.place?.()
      const origin = place?.at ?? at
      const to = place?.to ?? options.to
      if (place) image.setPosition(origin.x, origin.y).setRotation(place.angle ?? angle)
      if (options.projectile) effect.player = false // 飛行中不再依附施法者外觀。
      image.setAlpha(alpha)
      let frame = 0
      const distance = to ? Math.hypot(to.x - origin.x, to.y - origin.y) : 0
      const animate = (tween: Phaser.Tweens.Tween) => {
        const next = options.arrow ? arrowTrailStage(distance * tween.progress) : Math.min(5, Math.floor(tween.progress * 6))
        if (frame === next) return
        frame = next
        image.setTexture(frameKey(frame))
      }
      this.scene.tweens.add({
        targets: image, duration: until !== undefined && released(until) ? milliseconds(until) - (this.clock - queued) : duration,
        ...(spell || ((blade || options.arrow) && !reducedFieldMotion()) ? { onUpdate: animate } : {}),
        x: to?.x ?? origin.x, y: to?.y ?? origin.y - rise, ...(turn ? { rotation: image.rotation + turn } : {}),
        alpha: to ? alpha : 0,
        onComplete: () => {
          this.active.delete(image)
          image.destroy()
        },
      })
    }, { player: !!options.player })
  }

  delay(event: GameEvent) {
    return this.delays.get(event) ?? 0
  }

  releaseDelay(event: GameEvent) {
    const { wait, contactAt } = this.stroke(event) ?? { wait: 0, contactAt: releaseMs }
    return this.delay(event) + wait + contactAt
  }

  /** 同一刀可能掃過多個目標，以攻擊者和接觸時間合併，保留連擊的各刀。 */
  meleeSwing(event: Extract<GameEvent, { type: 'attack' }>, impact: Delay, run: (lateMs: number) => void) {
    if (event.magic || event.ranged || event.lineHit) return
    const { attacker } = event
    const contact = milliseconds(impact)
    const key = attacker.kind + '/' + (attacker.kind === 'player' ? '' : attacker.id) + '/' + contact
    if (this.swings.has(key)) return
    this.swings.add(key)
    // 長幀跨過起音時從刀風的當前位置接上，抵達落點就不再補播。
    const start = contact - 115
    const queued = this.clock
    this.after(Math.max(0, start), () => {
      const elapsed = this.clock - queued
      if (elapsed < contact) run(elapsed - start)
    }, {
      player: attacker.kind === 'player',
      swingMonsterId: attacker.kind === 'monster' ? attacker.id : undefined,
    })
  }

  /** 音效、未命中提示和受擊共用落點時間。飛行物保留放弦當幀才更新的時間物件。 */
  impactDelay(event: Extract<GameEvent, { type: 'attack' }>): Delay {
    if (event.lineHit) return this.delay(event) + lineContactMs(event.lineHit.step, event.lineHit.length)
    const stroke = this.stroke(event)
    if (stroke?.pierceImpact) return stroke.pierceImpact
    const previous = this.arrivals.get(event)
    if (previous) return previous
    if (!event.magic && !event.ranged) return this.delay(event) + (stroke?.wait ?? 0) + (stroke?.contactAt ?? contactMs)
    const player = event.attacker.kind === 'player'
    const flight = player && event.ranged && event.target.kind === 'monster' ? this.arrowFlight(event.target.id) : undefined
    const arrival = this.arrival(this.releaseDelay(event), player, flight)
    this.arrivals.set(event, arrival)
    return arrival
  }

  /** 射手與目標當下的距離要飛多久。目標已移除時用最後看到的位置，完全沒有座標才用固定時間。 */
  private arrowFlight(id: number) {
    const find = (snapshot?: Snapshot) => snapshot?.monsters.find(m => m.id === id)
    const last = find(this.previous) ?? find(this.departedFrom) ?? (this.previous && this.fallbackSite?.(id, this.previous))
    return () => {
      const site = find(this.previous) ?? last
      if (!site || !this.previous) return flightMs
      const from = this.chest(project(this.previous.player)), to = this.chest(project(site), id)
      return arrowFlightMs(bowString(from, to), to)
    }
  }

  private arrival(release: number, player: boolean, flight = () => flightMs): Arrival {
    const queued = this.clock
    const arrival: Arrival = { ms: release + flight() }
    this.after(release, () => {
      arrival.released = true
      arrival.ms = this.clock - queued + flight()
    }, { player })
    return arrival
  }

  stroke(event: GameEvent) {
    return this.strokes.get(event)
  }

  // 保留接觸畫格後再銜接下一招。連擊的數值、冷卻和出手次數由核心決定。
  private reserveStroke(contactAt: number) {
    const start = Math.max(this.clock, this.nextStrokeAt)
    this.nextStrokeAt = start + contactAt + maxFrameMs
    return { wait: start - this.clock, contactAt }
  }

  onCurrentMap(event: GameEvent) {
    return !this.departed.has(event)
  }

  departedMonster(id: number) {
    return this.departedFrom?.monsters.find(m => m.id === id)?.name
  }

  /** 回傳本幀是否中斷上一個玩家動作。 */
  begin(events: readonly GameEvent[], now: Snapshot, clock: number, meleeAt = contactMs, scroll?: Point, bowAt = releaseMs) {
    this.clock = clock
    this.scroll = scroll
    const movedSpace = this.previous && (this.previous.spaceId ?? this.previous.mapId) !== (now.spaceId ?? now.mapId)
    const before = movedSpace ? now : this.previous ?? now
    this.departedFrom = this.previous
    this.previous = now
    this.arrivals.clear()
    this.delays.clear()
    this.strokes.clear()
    this.swings.clear()
    this.departed.clear()
    // 死亡先發事件再換圖，回城與傳送則在抵達後才發。舊地圖的箭矢不能跟著過來。
    let start = 0
    events.forEach((event, i) => {
      if (event.type === 'map-changed' || event.type === 'player-died') start = i + 1
      if (isTravel(event)) start = i
      if (event.type === 'form-changed') {
        for (const earlier of events.slice(0, i)) {
          // 覺醒技能本身會發出 form-changed，不能把這次施法一併清掉。
          if (earlier.type === 'skill-used' && this.skills[earlier.skillId]?.effect.kind !== 'enter-form') this.departed.add(earlier)
          if (earlier.type === 'attack' && earlier.attacker.kind === 'player') this.departed.add(earlier)
        }
      }
    })
    const travel = movedSpace || start > 0 || events.some(isTravel)
    const interrupted = travel || events.some(e => e.type === 'form-changed')
    if (interrupted) {
      this.clear(!travel)
      this.nextStrokeAt = clock
      for (const event of events.slice(0, start)) this.departed.add(event)
    }
    for (const effect of this.pending) {
      if (effect.swingMonsterId !== undefined || clock < effect.queued + milliseconds(effect.delay)) continue
      this.pending.delete(effect)
      // 已被拾取或到期的物品不能在命中時重新冒出提示。
      const { result } = effect
      if (result?.type !== 'loot-dropped' || now.groundItems.some(item => item.id === result.groundItemId)) effect.run()
    }
    if (!events.some(event => event.type === 'killed')) this.flushMonsterSwings()
    // 噴流與張口畫格共用時鐘，追擊時只更新嘴的位置，目標仍是原預警格。
    for (const [image, { jet }] of this.active) {
      if (!jet || clock < jet.start) continue
      const caster = now.monsters.find(m => m.id === jet.monsterId)
      const progress = (clock - jet.start) / jet.duration
      if (caster && progress < 1) paintJet(this.scene, image, jet, caster, progress)
      else {
        this.active.delete(image)
        image.destroy()
      }
    }
    if (events.some(e => e.type === 'player-died')) this.flash('revive', now.player, 88, 720)
    for (let i = start; i < events.length; i++) {
      const event = events[i]
      if (!this.onCurrentMap(event)) continue
      if (event.type === 'skill-used') {
        let end = i + 1
        while (end < events.length && events[end].type !== 'skill-used') end++
        const skill = this.skills[event.skillId]
        if (skill) this.cast(event, skill, events.slice(i + 1, end), before, now, meleeAt, bowAt)
      } else if (event.type === 'attack' && event.attacker.kind === 'player') {
        if (!this.strokes.has(event)) this.strokes.set(event, this.reserveStroke(event.ranged ? bowAt : event.magic ? releaseMs : meleeAt))
      } else {
        this.event(event, before, now)
      }
      // 不依賴視圖存在，鏡頭外的攻擊與畫面內同時生效。
      if (event.type === 'counter-struck') this.receiveImpact?.(event, false)
      if (this.receiveImpact && event.type === 'attack' && event.hit) {
        const delay = this.impactDelay(event), queued = this.clock
        this.after(delay, () => this.receiveImpact?.(event, this.slays(event.target, delay, queued)), { player: event.attacker.kind === 'player' })
      }
    }
    return interrupted
  }

  /** 一次放弦共用一條直線。按各目標在箭道上的投影決定接觸時間，命中與否仍由核心決定。 */
  private pierce(cast: GameEvent, shots: readonly GameEvent[], before: Snapshot, now: Snapshot, stroke: { wait: number; contactAt: number }) {
    const release = stroke.wait + stroke.contactAt
    const queued = this.clock
    const missing: Arrival[] = []
    const targets = shots.flatMap(shot => {
      const delay: Arrival = { ms: release + flightMs }
      this.strokes.set(shot, { ...stroke, pierceImpact: delay })
      if (shot.type !== 'attack' || shot.target.kind !== 'monster') return []
      const id = shot.target.id
      const site = monsterSite(id, before, now) ?? this.fallbackSite?.(id, now)
      if (!site) {
        missing.push(delay)
        return []
      }
      const at = project(site)
      return [{ id, delay, at, chest: this.chest(at, id) }]
    })
    let caster = project(now.player)
    const distance = (p: Point) => Math.hypot(p.x - caster.x, p.y - caster.y)
    const locate = () => {
      caster = project(this.previous?.player ?? now.player)
      for (const target of targets) {
        const site = this.previous?.monsters.find(m => m.id === target.id)
        if (site) {
          target.at = project(site)
          target.chest = this.chest(target.at, target.id)
        }
      }
      targets.sort((a, b) => distance(a.at) - distance(b.at))
      return targets[targets.length - 1].at
    }
    let far = targets.length ? locate() : caster
    const whole: Arrival = { ms: release + flightMs }
    // 在箭與每個命中回呼之前，固定同一批放弦座標。缺座標仍以整段飛行時間為準。
    this.after(release, () => {
      if (targets.length) far = locate()
      const hand = bowString(caster, far)
      const flight = targets.length ? arrowFlightMs(hand, far) : flightMs
      for (const delay of [...missing, whole]) {
        delay.released = true
        delay.ms = this.clock - queued + flight
      }
      const dx = far.x - hand.x, dy = far.y - hand.y
      const lengthSquared = dx * dx + dy * dy
      for (const { at, delay } of targets) {
        const along = (at.x - hand.x) * dx + (at.y - hand.y) * dy
        const fraction = lengthSquared ? Math.max(0, Math.min(1, along / lengthSquared)) : 1
        delay.released = true
        delay.ms = this.clock - queued + Math.round(flight * fraction)
      }
    }, { player: true })
    if (!targets.length) {
      this.strokes.set(shots[shots.length - 1], stroke)
      return
    }
    this.strokes.set(cast, { ...stroke, aim: () => this.clock - queued < release ? locate() : far })
    // 排序和穿透時間依原腳點計算，只調整箭尖與每隻怪的技能圖位置。
    flyProjectile(this, () => this.chest(caster), () => targets[targets.length - 1].chest, 'arrow', false, release, true, whole)
    for (const target of targets) {
      const { delay, at } = target
      this.play('illustrations/casts/pierce-shot', at, shots.length > 1 ? 46 : 101, 355, {
        player: true, delay, rise: 4, alpha: shots.length > 1 ? 0.65 : 0.82,
        place: () => ({
          at: { x: target.chest.x, y: target.chest.y + 1 },
          angle: Math.atan2(target.at.y - caster.y, target.at.x - caster.x) + 0.65,
        }),
      })
    }
  }

  private cast(cast: Extract<GameEvent, { type: 'skill-used' }>, skill: SkillDef, results: readonly GameEvent[], before: Snapshot, now: Snapshot, meleeAt: number, bowAt: number) {
    const id = cast.skillId
    // 同一次施法的多個目標共用起手。普攻可能也在這個模擬幀發生，須分開。
    const shots = results.filter(e => e.type === 'attack' && e.attacker.kind === 'player' &&
      (e.skillId === id || (skill.effect.kind === 'magic-damage' && e.magic)))
    // 狀態被抵抗時不會有命中事件，範圍傷害也可能先結算旁邊的怪。以玩家指定的位置為準。
    if (cast.monsterId !== undefined && targetsEnemySpell(skill)) {
      const target = cast.monsterId
      const site = monsterSite(target, before, now) ?? this.fallbackSite?.(target, now)
      if (!site) return
      const aim = () => project(this.previous?.monsters.find(m => m.id === target) ?? site)
      const stroke = { ...this.reserveStroke(releaseMs), spell: true, aim }
      this.strokes.set(cast, stroke)
      const release = stroke.wait + stroke.contactAt
      const arrival = this.arrival(release, true)
      if (skill.effect.kind === 'status') {
        const kind = skill.effect.status
        const applied = results.find(e => e.type === 'status-applied' && e.target.kind === 'monster' &&
          e.target.id === target && e.status === kind)
        const refresh = before !== now && before.monsters.find(m => m.id === target)?.statuses.some(s => s.kind === kind)
        if (applied && !refresh) this.arrivals.set(applied, arrival)
      }
      for (const shot of shots) {
        this.strokes.set(shot, stroke)
        this.arrivals.set(shot, arrival)
      }
      flyProjectile(this, () => this.chest(project(this.previous?.player ?? now.player)),
        () => this.chest(aim(), target), 'spell', false, release, true, arrival, id)
      return
    }
    const drawn = id === 'cinder-arrow' || shots.some(e => e.type === 'attack' && e.ranged)
    const flying = drawn || shots.some(e => e.type === 'attack' && e.magic)
    const stroke = shots.length || flying ? this.reserveStroke(drawn ? bowAt : flying ? releaseMs : meleeAt) : { wait: 0, contactAt: 0 }
    if (id === 'pierce-shot' && shots.length) return this.pierce(cast, shots, before, now, stroke)
    // 迴旋斬只有一個圓周動作。三連刃共用起手，每刀各有落點、聲音和扣血時間。
    const caster = project(now.player)
    if (id === 'whirl-slash') {
      for (const shot of shots) this.strokes.set(shot, { ...stroke, blade: 'whirl' })
      this.play('dance/whirl', caster, 122, 300, {
        player: true, blade: 'whirl', alpha: .94, delay: stroke.wait + stroke.contactAt,
        place: () => {
          const at = project(this.previous?.player ?? now.player)
          return { at: { x: at.x, y: at.y - 13 } }
        },
      })
      return
    }
    if (id === 'swift-cut' || id === 'opening' || id === 'finale' || id === 'triple-edge') {
      const sequence: DanceTrail[] = id === 'triple-edge' ? ['cut', 'reverse', 'pierce']
        : [id === 'finale' ? 'finish' : id === 'opening' ? 'pierce' : 'cut']
      shots.forEach((shot, index) => {
        this.strokes.set(shot, { ...stroke, blade: sequence[index] })
        if (!index) return
        // 首刀出手後，後續劍氣與擊殺訊息跟已放出的箭一樣，不因覺醒而消失。
        const first = stroke.wait + stroke.contactAt
        const follow: Arrival = { ms: first + 105 * index }
        this.arrivals.set(shot, follow)
        this.after(first, () => { follow.released = true }, { player: true })
        this.nextStrokeAt += 105
      })
      return
    }
    const dash = results.find(e => e.type === 'dashed')
    if (id === 'phantom-step') {
      if (dash) {
        const from = this.chest(project(dash.from)), to = this.chest(project(dash.to))
        const angle = Math.atan2(to.y - from.y, to.x - from.x)
        // 核心已把角色送到終點。殘影從原位沿路收向角色，避免速度線在身後追趕。
        const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
        this.play('dance/step', center, Math.hypot(to.x - from.x, to.y - from.y), 185, { player: true, blade: 'step', angle })
      }
      return
    }
    if (id === 'blade-frenzy' || id === 'ember-dance-awakening') {
      const blade = id === 'blade-frenzy' ? 'frenzy' : 'awaken'
      this.play('dance/' + blade, this.chest(caster), blade === 'frenzy' ? 64 : 78, 450, { player: true, blade, rise: 9 })
      return
    }
    const sites = castSites(id, skill, results, before, now)
    for (const shot of shots) this.strokes.set(shot, stroke)
    const { wait, contactAt } = stroke
    if (skill.effect.kind === 'strike' && (skill.effect.shots || skill.effect.hits)) {
      shots.forEach((shot, i) => this.delays.set(shot, i * 60))
    }
    const key = 'illustrations/casts/' + id
    if (skill.effect.kind === 'dash' && dash) {
      const from = project(dash.from), to = project(dash.to)
      const angle = id === 'shadow-step' ? Math.atan2(to.y - from.y, to.x - from.x) : 0
      this.play(key, from, 52, 190, { to, angle, alpha: 0.7, player: true })
      return
    }
    const area = skill.shape && skill.shape.kind !== 'single'
    const friendly = skill.beneficiary || ['summon', 'buff', 'recall', 'rally', 'heal', 'shield', 'mp-restore', 'enter-form', 'stealth'].includes(skill.effect.kind)
    sites.forEach((site, i) => {
      const at = project(site)
      const bearing = Math.atan2(at.y - caster.y, at.x - caster.x)
      const target = 'id' in site && typeof site.id === 'number' && !friendly ? site.id : undefined
      const aim = () => project(this.previous?.monsters.find(m => m.id === target) ?? site)
      // 滯燼箭只有狀態判定，沒有伴隨 attack 事件。直接把箭圖飛向施法目標。
      if (id === 'cinder-arrow') {
        this.strokes.set(cast, { ...stroke, aim })
        const until = this.arrival(wait + contactAt, true, target === undefined ? undefined : this.arrowFlight(target))
        this.play(key, caster, flightArrowSize, flightMs, {
          arrow: 'cinder', projectile: true, until,
          player: true, delay: wait + contactAt, alpha: 1,
          place: () => {
            const shooter = project(this.previous?.player ?? now.player)
            const to = this.chest(aim(), target)
            const from = bowString(this.chest(shooter), to)
            return { at: from, angle: Math.atan2(to.y - from.y, to.x - from.x), to }
          },
        })
        return
      }
      const angle = ['firebolt', 'multishot', 'pierce-shot', 'precise-shot'].includes(id) ? bearing + 0.65 : 0
      const size = sites.length > 1 ? 46 : area ? 101 : 67
      const shot = flying && (shots.find(e => e.type === 'attack' && e.target.kind === 'monster' && e.target.id === target) ?? shots[0])
      const delay = shot && shot.type === 'attack' ? this.impactDelay(shot)
        : wait + contactAt + (skill.shape?.kind === 'line' ? i * 44 : i * 17)
      this.play(key, { x: at.x, y: at.y - (friendly ? 16 : 20) }, size, friendly ? 560 : 355,
        { player: true, angle, delay, rise: friendly ? 12 : 4, alpha: sites.length > 1 ? 0.65 : 0.82,
          place: target === undefined ? undefined : () => ({ at: this.chest(aim(), target) }),
        })
    })
  }

  levelUp(player: Point) {
    this.flash('level-up', player, 90, 720)
  }

  bossFall(at: Point) {
    this.flash('boss-fall', at, 104, 680, 31)
  }

  private flash(id: string, tile: Point | undefined, size = 58, duration = 420, lift = 20, rise = 9) {
    if (!tile) return
    const at = project(tile)
    this.play('illustrations/effects/' + id, { x: at.x, y: at.y - lift }, size, duration, { rise })
  }

  private event(event: GameEvent, before: Snapshot, now: Snapshot) {
    const { player } = now
    switch (event.type) {
      // 光環由世界轉場繪製，保留既有戰鬥回報。
      case 'returned-to-settlement':
      case 'returned-to-hunt':
      case 'teleported':
        this.recent.push(travelTexture(event.type === 'teleported' ? 'waystone' : 'recall'))
        return
      case 'form-changed':
        if (event.formId === 'ember-dance') return
        return this.flash(event.formId ? 'transform' : 'revert', player, 81, 580)
      case 'shield-absorbed': return this.flash('absorb', player, 56, 245)
      case 'enhanced': return this.flash(event.result === 'success' ? 'enhance' : 'shatter', player, 74, 560)
      case 'item-used':
        if (event.hp > 0) this.flash('heal', player)
        if (event.mp > 0) this.flash('mana', player)
        return
      case 'monster-spell-started': {
        const monster = monsterSite(event.monsterId, before, now)
        if (!monster) return
        const family = enemySpell(monster.kind, event.name)
        if (!family || family === 'physical') return this.flash('monster-cast', monster, 68, Math.min(700, event.castMs), this.chestHeight(event.monsterId))
        const at = this.chest(project(monster), event.monsterId)
        return this.play(enemyArt(family === 'hellfire' ? 'fire' : family), at, 48, Math.min(760, event.castMs), { alpha: .7 })
      }
      case 'monster-spell': {
        const monster = monsterSite(event.monsterId, before, now)
        if (monster && enemyCast(this, event, monster)) return
        return this.flash('monster-burst', event.center, 89, 350, 12)
      }
      case 'counter-struck': return this.flash('counter', monsterSite(event.monsterId, before, now), 52, 240, this.chestHeight(event.monsterId))
      case 'companion-spawned': return this.flash('summon', event, 54, 460, 1, 3)
      case 'companion-died':
      case 'companion-expired':
      case 'companion-dismissed': return this.flash('dismiss', before.companions.find(c => c.id === event.companionId && !c.pending))
      case 'skill-learned':
        if (this.skills[event.skillId]?.effect.kind === 'passive') {
          this.play('illustrations/casts/' + event.skillId, project(player), 65, 610, { rise: 32 })
        }
    }
  }
}
