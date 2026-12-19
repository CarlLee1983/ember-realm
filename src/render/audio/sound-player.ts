import Phaser from 'phaser'
import type { GameEvent } from '../../core/events'
import { audioFiles, audioRules, musicFile, soundCues, type SoundCue } from '../../data/audio'
import { impactKeys, ImpactMix } from './impacts'
import type { Profile } from '../../data/impact-profiles'
import { cueFor } from './cues'

const musicKey = 'music'

/** 給 E2E 觀察：各音效實際播過幾次，以及背景音樂是否正在播。 */
export interface AudioReport {
  readonly cues: Readonly<Partial<Record<SoundCue, number>>>
  readonly musicPlaying: boolean
  readonly samples: Readonly<Record<string, number>>
  readonly impactsLoaded: boolean
  /** 基本音效和音樂都已載入並解碼完成。 */
  readonly loaded: boolean
}

/** 瀏覽器要求先有使用者操作才准播聲音：第一次點擊或按鍵時呼叫 handler 一次。 */
function onFirstInteraction(handler: () => void) {
  const types = ['pointerdown', 'keydown'] as const
  const run = () => {
    for (const type of types) window.removeEventListener(type, run, true)
    handler()
  }
  for (const type of types) window.addEventListener(type, run, true)
}

/** 把核心事件變成音效、並管理背景音樂與靜音；核心不碰音訊，靜音只是核心快照裡的一個旗標。 */
export class SoundPlayer {
  private readonly sound: Phaser.Sound.BaseSoundManager
  private readonly mix = new ImpactMix()
  private readonly samples = new Map<string, number>()
  private muted = false
  private musicWanted = false
  private musicStarted = false
  private readonly played = new Map<SoundCue, number>()

  /** 音檔在場景建好之後才在背景載入，不擋住開場；還沒載好的音效與音樂先略過。 */
  constructor(private readonly scene: Phaser.Scene) {
    this.sound = scene.sound
    const base = `${import.meta.env.BASE_URL}audio/`
    for (const cue of soundCues) scene.load.audio(cue, base + audioFiles[cue])
    scene.load.audio(musicKey, base + musicFile)
    scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.startMusicIfReady()
      for (const key of impactKeys) scene.load.audio(key, base + 'strikes/' + key + '.ogg')
      scene.load.start()
    })
    scene.load.start()
    onFirstInteraction(() => {
      this.musicWanted = true
      this.startMusicIfReady()
    })
  }

  /** 靜音時音效不播、整個混音輸出歸零（音樂照跑，取消靜音立刻接上）。 */
  setMuted(muted: boolean) {
    if (muted === this.muted) return
    this.muted = muted
    this.sound.mute = muted
  }

  play(event: GameEvent) {
    const cue = cueFor(event)
    if (cue) this.playCue(cue)
  }

  /** 回傳 false 表示仍在解鎖或解碼。靜音時直接消耗這次登場。 */
  bossEntrance(): boolean {
    if (this.muted) return true
    if (this.sound.locked || !this.isLoaded('boss-entrance')) return false
    this.playCue('boss-entrance')
    return true
  }

  private readonly lastPickup = new Map<SoundCue, number>()

  private playCue(cue: SoundCue) {
    if (this.muted || !this.isLoaded(cue)) return
    // 大範圍擊殺仍能聽到稀有掉寶，零錢聲輕一點，讓出刀刃和怪物叫聲。
    const pickup = cue === 'coin' || cue === 'rare-drop'
    const now = performance.now()
    if (pickup && now - (this.lastPickup.get(cue) ?? -Infinity) < 160) return
    const volume = audioRules.sfxVolume * (cue === 'coin' ? .45 : 1)
    if (!this.sound.play(cue, { volume })) return
    if (pickup) this.lastPickup.set(cue, now)
    this.played.set(cue, (this.played.get(cue) ?? 0) + 1)
  }

  contact(event: Extract<GameEvent, { type: 'attack' }>, source: Profile, target: Profile) {
    if (!this.muted) this.mix.queue(event, source, target)
  }

  flushContacts() {
    this.mix.flush(key => this.isLoaded(key), (key, volume, rate, cue) => {
      if (this.muted || !this.sound.play(key, { volume, rate })) return false
      this.samples.set(key, (this.samples.get(key) ?? 0) + 1)
      if (cue) this.played.set(cue, (this.played.get(cue) ?? 0) + 1)
      return true
    })
  }

  report(): AudioReport {
    return {
      samples: Object.fromEntries(this.samples),
      impactsLoaded: impactKeys.every(key => this.isLoaded(key)),
      cues: Object.fromEntries(this.played),
      musicPlaying: this.sound.get(musicKey)?.isPlaying ?? false,
      loaded: [...soundCues, musicKey].every(key => this.isLoaded(key)),
    }
  }

  private isLoaded(key: string): boolean {
    return this.scene.cache.audio.exists(key)
  }

  /** 玩家操作過、音樂也載好了才播；音訊環境可能還在解鎖中，要等 Phaser 說解鎖了再播。 */
  private startMusicIfReady() {
    if (!this.musicWanted || this.musicStarted || !this.isLoaded(musicKey)) return
    this.musicStarted = true
    const start = () => this.sound.play(musicKey, { loop: true, volume: audioRules.musicVolume })
    if (this.sound.locked) this.sound.once(Phaser.Sound.Events.UNLOCKED, start)
    else start()
  }
}
