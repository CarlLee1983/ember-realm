const spellFiles = {
  'cast-arcane': 'spells/cast-arcane.ogg',
  'cast-fire': 'spells/cast-fire.ogg',
  'cast-ice': 'spells/cast-ice.ogg',
  'cast-storm': 'spells/cast-storm.ogg',
  'cast-venom': 'spells/cast-venom.ogg',
  'cast-heal': 'spells/cast-heal.ogg',
  'cast-ward': 'spells/cast-ward.ogg',
  'cast-hex': 'spells/cast-hex.ogg',
  'cast-warning': 'spells/cast-warning.ogg',
  'hound-inhale': 'spells/hound-inhale.ogg',
  'hound-fire': 'spells/hound-fire.ogg',
} as const
export type SpellCue = keyof typeof spellFiles

/** 音訊檔放在 public/audio/；來源與授權記錄在 docs/assets.md。 */
export const audioFiles = {
  hit: 'hit.ogg',
  'boss-entrance': 'boss-entrance.ogg',
  hurt: 'hurt.ogg',
  'level-up': 'level-up.ogg',
  coin: 'coin.ogg',
  'rare-drop': 'rare-drop.ogg',
  'epic-drop': 'epic-drop.ogg',
  death: 'death.ogg',
  recall: 'recall.ogg',
  hearth: 'hearth.ogg',
  waystone: 'waystone.ogg',
  ...spellFiles,
} as const
export type SoundCue = keyof typeof audioFiles
export const soundCues = Object.keys(audioFiles) as SoundCue[]

export const musicFile = 'ambient.ogg'

export const audioRules = {
  sfxVolume: 0.6,
  musicVolume: 0.3,
}
