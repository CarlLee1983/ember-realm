import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import { profiles } from '../../data/impact-profiles'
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

it('靜音、未受傷或叫聲未載入時不出聲呼痛，接觸音仍按實際命中計數', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  let decoded = false
  const audio = { exists: (key: string) => decoded || !key.startsWith('bellow-') }
  const player = new SoundPlayer({ sound, load, cache: { audio } } as unknown as Phaser.Scene)
  const strike = (damage: number) => {
    player.contact({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, damage, hit: true },
      profiles['ash-wolf'], profiles['basalt-ogre'])
    player.flushContacts()
  }
  player.setMuted(true)
  strike(10)
  expect(sound.play).not.toHaveBeenCalled()
  player.setMuted(false)
  strike(10)
  decoded = true
  strike(0)
  expect(sound.play).toHaveBeenCalledTimes(4)
  strike(10)
  expect(sound.play).toHaveBeenLastCalledWith(expect.stringMatching(/^bellow-/), expect.anything())
  expect(player.report().cues.hit).toBe(3)
})

it('同一波拾取不疊加金幣聲，下一波仍會響', () => {
  vi.stubGlobal('window', new EventTarget())
  const now = vi.spyOn(performance, 'now').mockReturnValue(0)
  const sound = { play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const player = new SoundPlayer({sound, load, cache:{audio:{exists:()=>true}}} as unknown as Phaser.Scene)
  const pickup = () => player.play({ type:'loot-bagged', loot:{kind:'gold',amount:3}, x:0, y:0 })
  pickup()
  pickup()
  expect(player.report().cues.coin).toBe(1)
  now.mockReturnValue(350)
  pickup()
  expect(player.report().cues.coin).toBe(2)
  now.mockRestore()
})
