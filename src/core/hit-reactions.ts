import type { Actor, GameEvent } from './events'
import type { Session } from './session'

export type ImpactEvent = Extract<GameEvent, { type: 'attack' | 'counter-struck' }>

const targetOf = (event: ImpactEvent): Actor => event.type === 'attack' ? event.target : { kind: 'monster', id: event.monsterId }

interface Reaction {
  until: number
  readyAt: number
}

const fresh = (): Reaction => ({ until: -1, readyAt: 0 })

/** 事件只認結算時的那一代受擊者。移除後即使原編號重生，也會拿到另一份計時。 */
export class HitReactions {
  readonly player = fresh()
  readonly monsters = new Map<number, Reaction>()
  readonly companions = new Map<number, Reaction>()
  private readonly pending = new WeakMap<ImpactEvent, Reaction>()

  private timerFor(actor: Actor, create: boolean) {
    if (actor.kind === 'player') return this.player
    const actors = actor.kind === 'monster' ? this.monsters : this.companions
    if (create && !actors.has(actor.id)) actors.set(actor.id, fresh())
    return actors.get(actor.id)
  }

  register(event: ImpactEvent, absorbed: number) {
    if (event.damage <= absorbed || (event.type === 'attack' && !event.hit)) return
    const target = this.timerFor(targetOf(event), true)
    if (target) this.pending.set(event, target)
  }

  receive(s: Session, event: ImpactEvent): number {
    const timer = this.pending.get(event)
    if (!timer) return 0
    this.pending.delete(event)
    const actor = targetOf(event)
    if (timer !== this.timerFor(actor, false) || s.timeMs < timer.readyAt) return 0
    if (actor.kind === 'companion' && !s.companions.some(other => other.id === actor.id && other.placed)) return 0
    const monster = actor.kind === 'monster' ? s.monsters.find(other => other.id === actor.id) : null
    if (monster === undefined) return 0
    const duration = monster?.kindData.boss ? 80 : 110
    timer.until = s.timeMs + duration
    timer.readyAt = s.timeMs + 340
    return duration
  }
}
