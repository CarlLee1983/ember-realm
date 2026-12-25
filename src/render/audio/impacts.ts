import type { ArmorMaterial } from '../../data/equipment'
import { audioRules, type SoundCue } from '../../data/audio'
import { cueFor } from './cues'
import type { GameEvent } from '../../core/events'
import { bodies, cries, type Cry, playerBodies, profiles, strikes, type Body, type Profile, type Strike } from '../../data/impact-profiles'

export const impactKeys = [...bodies, ...playerBodies, ...strikes, ...cries, 'knell-swing', 'bowstring'].flatMap(id => [1, 2, 3].map(take => id + '-' + take))
type Attack = Extract<GameEvent, { type: 'attack' }>
type Gear = { body?: ArmorMaterial; offhand?: ArmorMaterial }

function wornBody({ body, offhand }: Gear): Body {
  // 盾牌只帶出隨身裝具的震動，普通命中沒有格擋聲。
  if (body === 'heavy' || offhand === 'heavy') return 'plate'
  if (body === 'medium' || offhand) return 'padded'
  return body === 'light' ? 'cloth' : 'thud'
}

const weapons: Record<string, [Strike, number]> = {
  'one-handed-blade': ['blade', 1], 'two-handed-blade': ['blade', .84],
  'dual-daggers': ['blade', 1.2], 'whirl-blade': ['blade', 1.11],
  bow: ['arrow', 1], blunt: ['blunt', .86], staff: ['blunt', 1.12], 'lamp-staff': ['blunt', 1.03],
}

export function playerProfile(gear: Gear, form: string | undefined, weapon: string | null): Profile {
  const shape = form ? profiles['hunt-' + form] : undefined
  const hand = weapon && weapons[weapon]
  if (shape && (!hand || shape.strike === 'knell')) return shape
  return {
    body: shape?.body ?? wornBody(gear),
    strike: hand ? hand[0] : 'fist',
    rate: shape?.rate ?? 1,
    attackRate: hand ? hand[1] * Math.sqrt(shape?.rate ?? 1) : 1,
  }
}

export class ImpactMix {
  private readonly takes = new Map<string, number>()

  private nextCry = 0
  private readonly ready = new Map<Cry, number>()

  constructor(private readonly now = () => performance.now()) {}

  private sample(id: Body | Strike | Cry, rate: number) {
    const voice = id + '/' + rate
    const take = (this.takes.get(voice) ?? 0) % 3 + 1
    this.takes.set(voice, take)
    return { key: id + '-' + take, rate }
  }

  contact(event: Attack, source: Profile, target: Profile) {
    const strike = event.magic ? 'spell' : event.ranged && event.attacker.kind === 'player' ? 'arrow' : source.strike
    return { body: this.sample(target.body, target.rate), attack: this.sample(strike, source.attackRate ?? source.rate) }
  }

  private pending: { cue: SoundCue; cry?: Cry; layers: ReturnType<ImpactMix['contact']> }[] = []

  queue(event: Attack, source: Profile, target: Profile) {
    const cue = cueFor(event)
    if (cue) this.pending.push({ cue, cry: cue === 'hit' && event.damage > 0 ? target.cry : undefined, layers: this.contact(event, source, target) })
  }

  // 單獨一擊保留完整音量，多目標總峰值限制在單擊的 1.4 倍。
  flush(loaded: (key: string) => boolean, play: (key: string, volume: number, rate: number, cue?: SoundCue) => boolean) {
    if (!this.pending.length) return
    const gain = Math.min(1, 1.4 / this.pending.length)
    const now = this.now()
    let call: { key: string; rate: number; cry: Cry } | undefined
    for (const { cue, cry, layers: { body, attack } } of this.pending) {
      if (loaded(body.key) && loaded(attack.key) && play(body.key, .5 * gain, body.rate, cue)) {
        play(attack.key, .32 * gain, attack.rate)
        // 同一批接觸只取一聲，連擊時讓其他種類也有機會回應。
        if (cry && !call && now >= this.nextCry && now >= (this.ready.get(cry) ?? 0)) {
          const sample = this.sample(cry, Math.sqrt(body.rate))
          if (loaded(sample.key)) call = { ...sample, cry }
        }
      } else if (loaded(cue)) {
        play(cue, audioRules.sfxVolume * gain, 1, cue)
      }
    }
    if (call && play(call.key, .34, call.rate)) {
      this.nextCry = now + 650
      this.ready.set(call.cry, now + 1800)
    }
    this.pending.length = 0
  }
}
