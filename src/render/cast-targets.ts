import type { GameEvent } from '../core/events'
import type { Snapshot } from '../core/game'
import type { Point } from '../core/map'
import type { SkillDef } from '../data/skills'

export function monsterSite(id: number, before: Snapshot, now: Snapshot) {
  return now.monsters.find(m => m.id === id) ?? before.monsters.find(m => m.id === id)
}

/** 以本次施放之後的結算事件找位置，不重算傷害和命中。 */
export function castSites(id: string, skill: SkillDef, events: readonly GameEvent[], before: Snapshot, now: Snapshot): Point[] {
  const { effect, shape } = skill
  if (effect.kind === 'passive') return []
  const caster = [now.player]
  const allies = now.companions.filter(c => !c.pending)
  if (effect.kind === 'summon') {
    const summoned = allies.filter(c => c.kind === effect.companionKind)
    return summoned.length ? summoned : caster
  }
  if (effect.kind === 'rally' || effect.kind === 'recall') return [now.player, ...allies]
  if (skill.beneficiary === 'ally') {
    const sites: Point[] = []
    // 同伴治療與增益沒有獨立事件，僅在快照有對應變化時畫出受益者。
    if (events.some(e => e.type === 'recovered' || (e.type === 'buff-started' && e.skillId === id) ||
      (e.type === 'status-applied' && e.status === 'shield' && e.target.kind === 'player'))) sites.push(now.player)
    for (const ally of allies) {
      const prior = before.companions.find(c => c.id === ally.id)
      const gained = ally.buffs.find(b => b.skillId === id)
      const previous = prior?.buffs.find(b => b.skillId === id)
      const shielded = events.some(e => e.type === 'status-applied' && e.status === 'shield' && e.target.kind === 'companion' && e.target.id === ally.id)
      if (shielded || (effect.kind === 'heal' && prior && ally.hp > prior.hp) || (gained && gained.remainingMs > (previous?.remainingMs ?? 0))) sites.push(ally)
    }
    return sites.length ? sites : caster
  }
  if (shape?.kind === 'self-circle') return caster
  if (effect.kind === 'strike' || effect.kind === 'magic-damage' || (effect.kind === 'status' && effect.target === 'enemy')) {
    const targets = new Set<number>()
    for (const event of events) {
      if (effect.kind !== 'status' && event.type === 'attack' && event.attacker.kind === 'player' && event.target.kind === 'monster') targets.add(event.target.id)
      if (effect.kind === 'status' && event.type === 'status-applied' && event.status === effect.status && event.target.kind === 'monster') targets.add(event.target.id)
    }
    const locked = now.player.target ?? before.player.target
    if (!targets.size && locked !== null) targets.add(locked)
    const ids = [...targets].slice(0, !shape || shape.kind === 'single' ? 1 : shape.maxTargets)
    const sites = ids.flatMap(target => monsterSite(target, before, now) ?? [])
    return sites.length ? sites : caster
  }
  return caster
}
