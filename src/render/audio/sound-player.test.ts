import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import { SoundPlayer } from './sound-player'

vi.mock('phaser', () => ({ default: { Loader: { Events: { COMPLETE: 'complete' } } } }))
afterEach(() => vi.unstubAllGlobals())

it('首領登場只在音效已載入、解鎖且有聲時播放並計次', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: true, play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const audio = { exists: vi.fn(() => true) }
  const player = new SoundPlayer({ sound, load, cache: { audio } } as unknown as Phaser.Scene)
  expect(player.bossEntrance()).toBe(false)
  sound.locked = false
  player.setMuted(true)
  expect(player.bossEntrance()).toBe(true)
  player.setMuted(false)
  audio.exists.mockReturnValue(false)
  expect(player.bossEntrance()).toBe(false)
  expect(sound.play).not.toHaveBeenCalled()
  audio.exists.mockReturnValue(true)
  expect(player.bossEntrance()).toBe(true)
  expect(load.audio).toHaveBeenCalledWith('boss-entrance', expect.stringMatching(/audio\/boss-entrance\.ogg$/))
  expect(sound.play).toHaveBeenCalledWith('boss-entrance', expect.anything())
  expect(player.report().cues['boss-entrance']).toBe(1)
})
