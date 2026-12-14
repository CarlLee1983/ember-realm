import Phaser from 'phaser'
import type { GameEvent } from '../../core/events'
import { audioFiles, audioRules, musicFile, soundCues, type SoundCue } from '../../data/audio'
import { cueFor } from './cues'

const musicKey = 'music'

/** 給 E2E 觀察：各音效實際播過幾次，以及背景音樂是否正在播。 */
export interface AudioReport {
  readonly cues: Readonly<Partial<Record<SoundCue, number>>>
  readonly musicPlaying: boolean
  /** 全部音檔都已載入並解碼完成。 */
  readonly loaded: boolean
}

/** 瀏覽器要求先有使用者操作才准播聲音：第一次點擊或按鍵時呼叫 handler 一次。 */
function onFirstInteraction(handler: () => void) {
  const types = ['pointerdown', 'keydown'] as const
  const run = () => {
    for (const type of types) window.removeEventListener(type, run)
    handler()
  }
  for (const type of types) window.addEventListener(type, run)
}

/** 把核心事件變成音效、並管理背景音樂與靜音；核心不碰音訊，靜音只是核心快照裡的一個旗標。 */
export class SoundPlayer {
  private readonly sound: Phaser.Sound.BaseSoundManager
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
    scene.load.once(Phaser.Loader.Events.COMPLETE, () => this.startMusicIfReady())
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
    if (!cue || this.muted || !this.isLoaded(cue)) return
    this.sound.play(cue, { volume: audioRules.sfxVolume })
    this.played.set(cue, (this.played.get(cue) ?? 0) + 1)
  }

  report(): AudioReport {
    return {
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
