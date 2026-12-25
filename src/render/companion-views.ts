import type Phaser from 'phaser'
import type { CompanionSnapshot } from '../core/companion-snapshot'
import type { Point } from '../core/map'
import { ActorSprite, type Aim, type AttackKind } from './actor-sprite'
import { companionArt } from './art'
import { CreatureMotion } from './creature-motion'
import { depthOf, project } from './iso'

export class CompanionViews {
  private readonly actors = new Map<number, ActorSprite>()

  private previous: readonly CompanionSnapshot[] = []

  constructor(private readonly scene: Phaser.Scene) {}

  positionOf(id: number, companions: readonly CompanionSnapshot[]): Point | null {
    // 核心先移除死亡同伴，出手當幀仍可從上一幀取得落點。
    const visible = (c: CompanionSnapshot) => c.id === id && !c.pending
    return companions.find(visible) ?? this.previous.find(visible) ?? null
  }

  reset() {
    for (const actor of this.actors.values()) actor.destroy()
    this.actors.clear()
    this.previous = []
  }

  sync(companions: readonly CompanionSnapshot[], now: number, impacts?: ReadonlyMap<number, number>) {
    this.previous = companions
    for (const [id, actor] of this.actors) {
      if (companions.some(c => c.id === id && c.kind === actor.creature?.kind && !c.pending)) continue
      actor.destroy()
      this.actors.delete(id)
    }
    for (const companion of companions) {
      if (companion.pending) continue
      let actor = this.actors.get(companion.id)
      if (!actor) {
        const ring = this.scene.add.ellipse(0, 0, 27, 12).setStrokeStyle(1, 0x83d9bf)
        actor = new ActorSprite(this.scene, companionArt(companion.kind), [ring], 0.47, new CreatureMotion(companion.kind, companion.id))
        this.actors.set(companion.id, actor)
      }
      const duration = impacts?.get(companion.id)
      if (duration) actor.receiveImpact(now, duration)
      actor.update(now, project(companion), depthOf(companion))
    }
  }

  attackToward(id: number, toward: Aim, now: number, kind: AttackKind, from?: Point) {
    this.actors.get(id)?.attackToward(now, toward, kind, from)
  }

  figures() {
    return [...this.actors.values()].map(actor => actor.figure)
  }

  frames(now: number) {
    return Object.fromEntries([...this.actors].map(([id, actor]) => [id, actor.frame(now)]))
  }

  textures(): Readonly<Record<number, string>> {
    return Object.fromEntries([...this.actors].map(([id, actor]) => [id, actor.texture]))
  }
}
