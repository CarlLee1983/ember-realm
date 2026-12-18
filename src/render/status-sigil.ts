import type { ChipIcon } from './status-chips'

const colors: Record<ChipIcon['kind'], Record<string, string>> = {
  form: {},
  item: {
    'green-potion': '#5ae595',
    'greater-green-potion': '#8bfa66',
    'courage-potion': '#ffad43',
    'blue-potion': '#58b8ff',
    'wisdom-potion': '#c59cff',
    'iron-tonic': '#9ac6ed',
    'hawkeye-tonic': '#ffd765',
    'might-tonic': '#ff8668',
    'agility-tonic': '#63e9da',
    'wind-wafer': '#a2e96e',
    'shadow-dew': '#aa92fd',
    'ember-wine': '#ff6644',
    'star-nectar': '#8cbeff',
    'lamp-oil': '#ffdf84',
  },
  skill: {
    'swift-wind': '#57f7ca',
    'giant-strength': '#f6845d',
    'cats-grace': '#7af4de',
    'stone-skin': '#9db6ec',
    'blade-blessing': '#ffe07a',
    'clear-mind': '#50beff',
    'life-bloom': '#70f3a9',
    'arcane-fire': '#cd8fff',
    'battle-fervor': '#ff8554',
    'ash-ward': '#89d4ff',
    'riposte-stance': '#ffbe79',
    'ember-sight': '#ffbc57',
    'ash-stride': '#ff9b5a',
    'ward-of-ash': '#c598ff',
    'smoke-veil': '#bd99fa',
    'ember-surge': '#fc7561',
    'blade-frenzy': '#fa8e67',
    'lamp-ward': '#ffe399',
    'lamp-valor': '#ffbb58',
    'rally-command': '#ffc86f',
    'all-lamps': '#ffeda6',
  },
  status: {
    'shield': '#83e9ff',
    'stealth': '#b795fc',
    'combo': '#ffc875',
    'stun': '#ff866e',
    'bind': '#ff7058',
    'freeze': '#85b9ff',
    'slow': '#e29aaa',
    'silence': '#ed849b',
    'sleep': '#c988f0',
    'dot': '#ff6868',
    'taunt': '#ff7759',
    'brand': '#f26b68',
    'defense-down': '#ff8859',
  },
}

export function statusSigil({ kind, id }: ChipIcon): { src: string; color: string } | null {
  const palette = colors[kind]
  if (!Object.hasOwn(palette, id)) return null
  return { src: `sigils/${id}.png`, color: palette[id] }
}
