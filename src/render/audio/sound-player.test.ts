import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import { profiles } from '../../data/impact-profiles'
import { SoundPlayer } from './sound-player'

vi.mock('phaser', () => ({ default: { Loader: { Events: { COMPLETE: 'complete' } } } }))
afterEach(() => vi.unstubAllGlobals())

it('進場時音效尚未解碼只等到前搖中段，中斷、靜音或過時的警告不補播', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: false, play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  let loaded = false
  const player = new SoundPlayer({ sound, load, cache: { audio: { exists: () => loaded } } } as unknown as Phaser.Scene)
  const warning = { id: 7, casting: { name: '獄火吐息', castMs: 1200, remainingMs: 1050, tiles: [{ x: 5, y: 3 }] } }
  const start = () => {
    player.warn(7, '獄火吐息', 'hound-inhale')
    player.flushWarnings([warning])
  }
  start()
  player.flushWarnings([])
  loaded = true
  player.flushWarnings([warning])
  loaded = false
  start()
  player.setMuted(true)
  player.setMuted(false)
  loaded = true
  player.flushWarnings([warning])
  loaded = false
  start()
  player.play({ type: 'returned-to-settlement', at: { x: 1, y: 1 } })
  loaded = true
  player.flushWarnings([warning])
  loaded = false
  start()
  loaded = true
  player.flushWarnings([{ id: 7, casting: { ...warning.casting, remainingMs: 120 } }])
  expect(sound.play).not.toHaveBeenCalled()
  loaded = false
  start()
  loaded = true
  player.flushWarnings([warning])
  player.flushWarnings([warning])
  expect(player.report().cues['hound-inhale']).toBe(1)
})

it('施法尊重靜音和解鎖，群怪同時施法合併同音色，仍聽得到自己的出招與地獄犬警告', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: true, play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  let loaded = true
  const player = new SoundPlayer({ sound, load, cache: { audio: { exists: () => loaded } } } as unknown as Phaser.Scene)
  expect(load.audio).toHaveBeenCalledWith('cast-fire', expect.stringMatching(/audio\/spells\/cast-fire\.ogg$/))
  player.cast('cast-fire', 'player')
  sound.locked = false
  loaded = false
  player.cast('cast-fire', 'player')
  loaded = true
  player.setMuted(true)
  player.cast('hound-inhale', 'enemy')
  player.setMuted(false)
  expect(sound.play).not.toHaveBeenCalled()
  const now = vi.spyOn(performance, 'now').mockReturnValue(0)
  try {
    for (let i = 0; i < 4; i++) player.cast('cast-fire', 'enemy')
    player.cast('cast-fire', 'player')
    player.cast('hound-inhale', 'enemy')
    expect(player.report().cues).toEqual({ 'cast-fire': 2, 'hound-inhale': 1 })
    now.mockReturnValue(350)
    player.cast('cast-fire', 'enemy')
    expect(player.report().cues['cast-fire']).toBe(3)
  } finally {
    now.mockRestore()
  }
})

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

it('喪鐘騎士同幀揮刀分攤音量，只輪替與計入成功播放的揮刀聲', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: true, play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const audio = { exists: vi.fn(() => true), get: () => audio.exists() ? {} : undefined }
  const player = new SoundPlayer({ sound, load, cache: { audio } } as unknown as Phaser.Scene)
  load.once.mock.calls[0][1]()
  expect(load.audio).toHaveBeenCalledWith('knell-swing-3', expect.stringMatching(/audio\/strikes\/knell-swing-3\.ogg$/))
  const swing = () => {
    player.knellSwing()
    player.flushContacts()
  }
  swing()
  sound.locked = false
  audio.exists.mockReturnValue(false)
  swing()
  audio.exists.mockReturnValue(true)
  player.knellSwing()
  player.setMuted(true)
  player.knellSwing()
  player.setMuted(false)
  player.flushContacts()
  expect(sound.play).not.toHaveBeenCalled()
  sound.play.mockReturnValue(false)
  swing()
  expect(player.report().samples).toEqual({})
  sound.play.mockReturnValue(true)
  swing()
  expect(sound.play).toHaveBeenLastCalledWith('knell-swing-1', expect.objectContaining({ volume: .48 }))
  player.knellSwing()
  swing()
  expect(sound.play).toHaveBeenLastCalledWith('knell-swing-3', expect.objectContaining({ volume: .24 }))
  swing()
  expect(player.report().samples).toEqual({ 'knell-swing-1': 2, 'knell-swing-2': 1, 'knell-swing-3': 1 })
  expect(player.report().cues).toEqual({})
})

it('揮刀聲跳過未解碼與播放失敗的版本，輪完後從頭挑選', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: false, play: vi.fn((key: string) => key !== 'knell-swing-3'), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const audio = { exists: (key: string) => key !== 'knell-swing-2', get: (key: string) => audio.exists(key) ? {} : undefined }
  const player = new SoundPlayer({ sound, load, cache: { audio } } as unknown as Phaser.Scene)
  const swing = () => {
    player.knellSwing()
    player.flushContacts()
  }
  swing()
  swing()
  expect(player.report().samples).toEqual({ 'knell-swing-1': 2 })
  sound.play.mockReturnValue(true)
  swing()
  swing()
  expect(player.report().samples).toEqual({ 'knell-swing-1': 3, 'knell-swing-3': 1 })
})

it('同幀每刀保留自己的逾時秒數，跳過未解碼的刀聲也不讓命中跟著快轉', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: false, play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const audio = { exists: (key: string) => key !== 'knell-swing-1', get: (key: string) => audio.exists(key) ? {} : undefined }
  const player = new SoundPlayer({ sound, load, cache: { audio } } as unknown as Phaser.Scene)
  player.knellSwing(95)
  player.knellSwing(8)
  player.contact({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 1 },
    profiles['hunt-knell-knight'], profiles['forge-colossus'])
  player.flushContacts()
  expect(sound.play).toHaveBeenCalledWith('knell-swing-2', { volume: .24, rate: 1, seek: .095 })
  expect(sound.play).toHaveBeenCalledWith('knell-swing-3', { volume: .24, rate: 1, seek: .008 })
  expect(sound.play).toHaveBeenCalledWith('metal-1', { volume: .5, rate: .75 })
  expect(player.report().cues.hit).toBe(1)
})

it('HTML5 備援全域解鎖後，個別仍鎖定的刀聲不送進 Phaser 等候補播', () => {
  vi.stubGlobal('window', new EventTarget())
  const locked = new Set(['knell-swing-1', 'knell-swing-2', 'knell-swing-3'])
  const sound = { locked: false, play: vi.fn((key: string) => !locked.has(key)), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const audio = { exists: () => true, get: (key: string) => [{ dataset: { locked: String(locked.has(key)) } }] }
  const player = new SoundPlayer({ sound, load, cache: { audio } } as unknown as Phaser.Scene)
  player.knellSwing()
  player.flushContacts()
  expect(sound.play).not.toHaveBeenCalled()
  locked.delete('knell-swing-2')
  player.flushContacts()
  expect(sound.play).not.toHaveBeenCalled()
  player.knellSwing(95)
  player.flushContacts()
  expect(sound.play).toHaveBeenCalledTimes(1)
  expect(sound.play).toHaveBeenCalledWith('knell-swing-2', { volume: .48, rate: 1, seek: .095 })
})

it('同幀放出的箭只響一聲弓弦，依序輪替，靜音與未解鎖時不補播', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: true, play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const player = new SoundPlayer({ sound, load, cache: { audio: { exists: () => true, get: () => ({}) } } } as unknown as Phaser.Scene)
  player.bowRelease()
  sound.locked = false
  player.flushContacts()
  player.bowRelease()
  player.setMuted(true)
  player.setMuted(false)
  player.flushContacts()
  expect(sound.play).not.toHaveBeenCalled()
  for (const arrows of [6, 1, 1, 1]) {
    for (let i = 0; i < arrows; i++) player.bowRelease()
    player.flushContacts()
  }
  expect(player.report().samples).toEqual({ 'bowstring-1': 2, 'bowstring-2': 1, 'bowstring-3': 1 })
})

it('缺一段弓弦聲時改播下一段', () => {
  vi.stubGlobal('window', new EventTarget())
  const sound = { locked: false, play: vi.fn(() => true), get: vi.fn() }
  const load = { audio: vi.fn(), once: vi.fn(), start: vi.fn() }
  const audio = { exists: () => true, get: (key: string) => key === 'bowstring-1' ? undefined : {} }
  const player = new SoundPlayer({ sound, load, cache: { audio } } as unknown as Phaser.Scene)
  for (let i = 0; i < 3; i++) {
    player.bowRelease()
    player.flushContacts()
  }
  expect(player.report().samples).toEqual({ 'bowstring-2': 2, 'bowstring-3': 1 })
})
