import { expect, it } from 'vitest'
import { profiles } from '../../data/impact-profiles'
import { cueFor } from './cues'
import { ImpactMix, playerProfile } from './impacts'

const hit = { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 3 } as const
const knight = playerProfile({}, 'knell-knight', 'one-handed-blade')

it('同伴挨打有聲音，迴避不播', () => {
  expect(cueFor({ ...hit, attacker: hit.target, target: { kind: 'companion', id: 2 } })).toBe('hurt')
  expect(cueFor({ ...hit, hit: false })).toBeNull()
})

it('本職與變身採有效武器與外形，喪鐘騎士另有劍鳴', () => {
  expect(knight).toMatchObject({ body: 'metal', strike: 'knell' })
  expect(playerProfile({}, 'ember-claw', null)).toMatchObject({ body: 'fur', strike: 'claw' })
  expect(playerProfile({ body: 'light' }, undefined, 'staff')).toMatchObject({ body: 'cloth', strike: 'blunt' })
  expect(playerProfile({}, undefined, null).strike).toBe('fist')
  expect(playerProfile({}, undefined, 'dual-daggers').strike).toBe('blade')
})

it('同種連擊輪替三個錄音，同材質異種有不同重量，法術和箭矢優先', () => {
  const mix = new ImpactMix()
  const strike = (id: string, extra = {}) => mix.contact({ ...hit, ...extra }, knight, profiles[id])
  const hits = Array.from({ length: 4 }, () => strike('ash-wolf'))
  expect(hits.map(x => x.body.key)).toEqual(['fur-1', 'fur-2', 'fur-3', 'fur-1'])
  expect(hits.map(x => x.attack.key)).toEqual(['knell-1', 'knell-2', 'knell-3', 'knell-1'])
  expect(strike('ash-packlord').body.rate).toBeLessThan(hits[0].body.rate)
  expect(strike('slag-golem', { magic: true }).attack.key).toMatch(/^spell-/)
  expect(strike('ash-beetle', { ranged: true }).attack.key).toMatch(/^arrow-/)
})

it('同幀十個命中均有兩層且合成峰值有餘裕，樣本缺少只播一次後備音', () => {
  const mix = new ImpactMix()
  const voices: { key: string; volume: number }[] = []
  const play = (key: string, volume: number) => { voices.push({ key, volume }); return true }
  for (let i = 0; i < 10; i++) mix.queue(hit, knight, profiles['ash-wolf'])
  mix.flush(() => true, play)
  expect(voices).toHaveLength(20)
  expect(voices.reduce((sum, v) => sum + v.volume * (v.key.startsWith('fur') ? .57 : .4), 0)).toBeLessThan(.65)
  voices.length = 0
  mix.queue(hit, knight, profiles['ash-wolf'])
  mix.flush(key => !key.startsWith('knell'), play)
  expect(voices.map(v => v.key)).toEqual(['hit'])
})

it('同伴出手、怪物攻擊同伴各依雙方身分播放，未命中不消耗變體', () => {
  const mix = new ImpactMix()
  const companion = { kind: 'companion', id: 2 } as const
  const pet = profiles['merc-hearth-bow'], wolf = profiles['ash-wolf']
  const incoming = { ...hit, attacker: hit.target, target: companion }
  mix.queue({ ...incoming, hit: false }, wolf, pet)
  mix.queue(incoming, wolf, pet)
  mix.queue({ ...hit, attacker: companion, ranged: true }, pet, wolf)
  const played: string[] = []
  mix.flush(() => true, (key, _, __, cue) => {
    played.push([key, cue].filter(Boolean).join('/'))
    return true
  })
  expect(played).toEqual(['cloth-1/hurt', 'bite-1', 'fur-1/hit', 'arrow-1'])
})

it('拿雙短刃不改變變身的受擊重量', () => {
  const mix = new ImpactMix()
  const shape = playerProfile({}, 'ash-moth', 'dual-daggers')
  const incoming = mix.contact({ ...hit, attacker: hit.target, target: hit.attacker }, profiles['ash-wolf'], shape)
  expect(incoming.body.rate).toBe(profiles['hunt-ash-moth'].rate)
})

it('未穿防具的守爐衛受擊是短悶聲，甲蟲與狼的咬擊仍各有速度', () => {
  const target = playerProfile({}, undefined, 'one-handed-blade')
  const incoming = { ...hit, attacker: hit.target, target: hit.attacker }
  const mix = new ImpactMix()
  mix.queue({ ...incoming, hit: false }, profiles['ash-beetle'], target)
  mix.queue(incoming, profiles['ash-beetle'], target)
  const voices: unknown[] = []
  mix.flush(() => true, (...voice) => { voices.push(voice); return true })
  expect(voices).toEqual([['thud-1', .5, 1, 'hurt'], ['bite-1', .32, 1.14]])
  expect(mix.contact(incoming, profiles['ash-wolf'], target)).toEqual({
    body: { key: 'thud-2', rate: 1 }, attack: { key: 'bite-1', rate: 1 },
  })
})

it('受擊依實穿胸甲和盾的材質，變身優先，持盾不冒出格擋音', () => {
  const incoming = { ...hit, attacker: hit.target, target: hit.attacker }
  expect(playerProfile({}, 'unknown', null).body).toBe('thud')
  for (const [gear, body] of [
    [{}, 'thud'], [{ body: 'light' }, 'cloth'], [{ body: 'medium' }, 'padded'],
    [{ body: 'heavy' }, 'plate'], [{ offhand: 'light' }, 'padded'],
    [{ body: 'light', offhand: 'heavy' }, 'plate'], [{ body: 'heavy', offhand: 'light' }, 'plate'],
  ] as const) {
    const target = playerProfile(gear, undefined, 'one-handed-blade')
    expect(new ImpactMix().contact(incoming, profiles['ash-wolf'], target)).toEqual({
      body: { key: body + '-1', rate: 1 }, attack: { key: 'bite-1', rate: 1 },
    })
    expect(playerProfile(gear, 'ash-moth', 'one-handed-blade').body).toBe('wing')
  }
})

it('一群受傷只有一聲叫喊，連擊保留接觸聲，冷卻後更換叫聲', () => {
  let now = 0
  const mix = new ImpactMix(() => now)
  const keys: string[] = []
  const play = (key: string) => { keys.push(key); return true }
  const strike = (id: string) => mix.queue(hit, knight, profiles[id])
  strike('web-spinner')
  strike('salt-mummy')
  mix.flush(() => true, play)
  expect(keys).toEqual(['shell-1', 'knell-1', 'bone-1', 'knell-2', 'chitter-1'])
  now = 200
  strike('basalt-ogre')
  mix.flush(() => true, play)
  expect(keys.slice(5)).toEqual(['stone-1', 'knell-3'])
  now = 850
  strike('web-spinner')
  strike('salt-mummy')
  mix.flush(() => true, play)
  expect(keys.at(-1)).toBe('moan-1')
  now = 2200
  strike('web-spinner')
  mix.flush(() => true, play)
  expect(keys.at(-1)).toBe('chitter-2')
})
