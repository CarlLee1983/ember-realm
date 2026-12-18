/** 音效的種類；由核心事件對應而來（見 src/render/audio/cues.ts）。 */
export const soundCues = ['hit', 'hurt', 'level-up', 'coin', 'rare-drop', 'epic-drop', 'death', 'recall', 'hearth', 'waystone'] as const
export type SoundCue = (typeof soundCues)[number]

/** 音訊檔放在 public/audio/；來源與授權記錄在 docs/assets.md。 */
export const audioFiles = {
  hit: 'hit.ogg',
  hurt: 'hurt.ogg',
  'level-up': 'level-up.ogg',
  coin: 'coin.ogg',
  'rare-drop': 'rare-drop.ogg',
  'epic-drop': 'epic-drop.ogg',
  death: 'death.ogg',
  recall: 'recall.ogg',
  hearth: 'hearth.ogg',
  waystone: 'waystone.ogg',
} as const satisfies Readonly<Record<SoundCue, string>>

export const musicFile = 'ambient.ogg'

export const audioRules = {
  sfxVolume: 0.6,
  musicVolume: 0.3,
}
