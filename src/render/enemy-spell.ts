import type { SkillDef } from '../data/skills'
import { monsterKinds } from '../data/monsters'

export const enemyElements = ['fire', 'ice', 'thunder', 'venom', 'bind', 'wind', 'lull', 'hush', 'arcane'] as const
export type EnemyElement = typeof enemyElements[number]
export const enemyArt = (element: EnemyElement) => 'illustrations/effects/enemy-' + element
export const hellfireArt = 'illustrations/effects/hellfire'

// 先辨認同一隻怪的不同招式。魔法傷害共用同一種核心效果，元素由施法者的原畫與招式設定決定。
const elements: Readonly<Record<string, EnemyElement | 'hellfire'>> = {
  hellhound: 'hellfire',
  'mirror-moth': 'arcane', 'flameless-keeper': 'thunder', 'last-watchman': 'hush',
  'pitch-burner': 'fire', 'severed-captain': 'bind', 'tide-caller': 'ice', 'valve-colossus': 'wind',
  'lantern-ray': 'fire', 'magma-imp': 'fire', 'forge-colossus': 'fire', 'ember-miner': 'fire', 'ash-priest': 'fire',
  'shell-king': 'wind', 'rift-drake': 'wind', 'gale-warlock': 'wind', 'gale-lord': 'wind', 'dust-djinn': 'wind',
  'slag-seer': 'ice', 'tallow-shade': 'ice',
  'storm-manta': 'thunder', 'snuffed-overseer': 'thunder',
  'bog-elder-toad': 'venom', 'rust-crown-lord': 'venom', 'bog-lantern': 'venom',
}

export function enemySpellDetails(kind: string, name: string) {
  const skill = monsterKinds[kind]?.spells?.find(({ skill }) => skill.name === name)?.skill
  if (skill) return { skill, family: familyOf(kind, skill.effect) }
}

export function enemySpell(kind: string, name: string) {
  return enemySpellDetails(kind, name)?.family
}

function familyOf(kind: string, effect: SkillDef['effect']): EnemyElement | 'hellfire' | 'physical' | undefined {
  if (effect.kind === 'strike') return 'physical'
  if (effect.kind === 'magic-damage') return elements[kind] ?? 'arcane'
  if (effect.kind === 'status') {
    switch (effect.status) {
      case 'slow': return kind === 'wick-crab' ? 'bind' : 'ice'
      case 'sleep': return 'lull'
      case 'bind': return 'bind'
      case 'dot': return 'venom'
      case 'silence': return 'hush'
      default: return 'arcane'
    }
  }
}
