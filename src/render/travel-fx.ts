import type { GameEvent } from '../core/events'
import type { Point } from '../core/map'
import { project } from './iso'

type TravelEvent = Extract<GameEvent, { type: 'returned-to-settlement' | 'returned-to-hunt' | 'teleported' }>
export { isTravel } from '../core/events'

type Travel = 'recall' | 'hearth' | 'waystone'
export function travelTexture(travel: Travel) {
  return 'illustrations/effects/' + (travel === 'waystone' ? 'teleport' : 'recall')
}

interface Trip {
  travel: Travel
  at: Point
  start: number
  reduced: boolean
}

export class TravelTimeline {
  private trip?: Trip

  begin(event: TravelEvent, start: number, reduced: boolean) {
    const travel = event.type === 'teleported' ? 'waystone'
      : event.type === 'returned-to-hunt' || event.source === 'hearth-ring' ? 'hearth' : 'recall'
    this.trip = { travel, at: project(event.at), start, reduced }
  }

  clear() {
    this.trip = undefined
  }

  reveal(now: number) {
    if (this.trip && this.sample(now)?.stage === 'depart') this.trip.start = now - 170
  }

  sample(now: number) {
    const trip = this.trip
    if (!trip) return
    const age = now - trip.start
    if (age >= (trip.reduced ? 200 : 650)) return
    if (trip.reduced) return { ...trip, stage: 'arrive', progress: 0 }
    const stage = age < 170 ? 'depart' : 'arrive'
    return { ...trip, stage, progress: stage === 'depart' ? age / 170 : (age - 170) / 480 }
  }
}
