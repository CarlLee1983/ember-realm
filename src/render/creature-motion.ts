import { huntForm, huntId } from '../data/hunts'
import { gaitOf, type Gait } from './creature-gaits'

export const playerIdentity = (classId: string, formId?: string) => formId ? huntId(formId) : 'hero-' + classId

/** 只保留物種和步距。每一次換步及出手都由整身畫格表現。 */
export class CreatureMotion {
  readonly gait: Gait
  readonly form?: string
  constructor(readonly kind: string, readonly instance: number) {
    this.form = kind === 'hunt-ember-dance' ? 'ember-dance' : huntForm(kind)
    this.gait = gaitOf(this.form ?? kind) ?? (kind === 'hero-ashhunter' || kind === 'hero-flamespeaker' ? 'draw' : 'walk')
  }
}

// 只有真正的振翅與懸浮原畫可以在原地循環。地面角色站定時不踏步。
const flapping = new Set([
  'canary-ghost','canyon-vulture','ember-crow','ember-moth','flute-kite','glare-bat','ink-owl',
  'kiln-wasp','psalm-moth','reed-finch','slag-bat','soot-bat','ash-moth','cinder-crow','ember-dance',
  'gale-vulture','lamp-wisp','silk-glider','surf-gull','mirror-moth',
])
const drifting = new Set([
  'choir-skull','dust-djinn','eclipse-scribe','gale-lord','ghost-orchid','lodestone-maw','mirror-wisp',
  'ore-bloom','pollen-puff','shaft-mourner','tallow-shade','willow-wraith','wind-sylph','cinder-wisp',
  'forge-wraith','bog-lantern','sand-ray','storm-manta','lantern-ray',
])

export function hoverFrame(id:string, now:number, instance:number, reduced:boolean) {
  if (reduced) return 8
  const hold = id === 'fallen-gargoyle' ? 145 : id === 'rift-drake' ? 118 : flapping.has(id) ? 88 : drifting.has(id) ? 208 : 0
  return hold ? (Math.floor(now / hold) + 3 * instance) % 8 : 8
}
