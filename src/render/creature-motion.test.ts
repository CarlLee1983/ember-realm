import { expect, it } from 'vitest'
import { huntForm, huntKinds } from '../data/hunts'
import { companionKinds } from '../data/companions'
import { gaitOf } from './creature-gaits'
import { CreatureMotion } from './creature-motion'
import { profiles } from '../data/impact-profiles'
import { monsterTexture } from './art'
import { monsterSizes } from './monster-size'
import { fullFrameKey, fullFrameIndex } from './full-frames'

const roster = [...Object.keys(huntKinds), ...Object.keys(companionKinds)]

it('所有怪物、獵物和同伴都有依原畫挑選的步態', () => {
  expect(roster).toHaveLength(216)
  expect(new CreatureMotion('hellhound', 1).gait).toBe('run')
  expect(new CreatureMotion('rift-drake', 1).gait).toBe('wing')
  expect(roster.filter(kind => !gaitOf(huntForm(kind) ?? kind))).toEqual([])
  const profiles = new Set(roster.map(kind => new CreatureMotion(kind, 1).gait))
  expect(profiles).toEqual(new Set(['wing', 'crawl', 'hop', 'run', 'stomp', 'float', 'walk', 'draw']))
  expect(new CreatureMotion('hunt-aurora-archer', 1).gait).toBe('draw')
  expect(new CreatureMotion('merc-ferry-spear', 1).gait).toBe('walk')
  expect(new CreatureMotion('lamp-wisp', 1).gait).toBe('float')
})

it('飛行、爬行、重踏和跳躍都使用八張姿勢，步長隨體型改變', () => {
  const frames = (id:string) => {
    const { gait }=new CreatureMotion(id, 1)
    return Array.from({length:300},(_,i)=>fullFrameIndex(gait,(i+1)/100))
  }
  for(const id of roster) expect(new Set(frames(id)).size,id).toBe(8)
  expect(frames('marsh-frog').indexOf(7)).toBeLessThan(frames('bell-titan').indexOf(7))
  expect(new CreatureMotion('hunt-ember-dance',0).gait).toBe('wing')
})

it('無論走多遠，攻擊都依同一個放弦點、命中點切換，收勢後回到站姿',()=>{
  for(const id of roster){
    const {gait}=new CreatureMotion(id,1)
    expect(fullFrameIndex(gait,3,145,'arrow'),id).toBe(13)
    expect(fullFrameIndex(gait,1,159),id).toBe(12)
    expect(fullFrameIndex(gait,2,160),id).toBe(13)
    expect(fullFrameIndex(gait,0,360),id).toBe(8)
  }
})

import { hoverFrame } from './creature-motion'

it('空中停留也有完整振翅或舒展的姿勢，同種錯開，減少動態時保持靜止',()=>{
  for (const id of ['ash-moth','ember-dance','soot-bat','gale-vulture','lamp-wisp','mirror-wisp','sand-ray','surf-gull','lantern-ray','mirror-moth']){
    const phase=Array.from({length:150},(_,i)=>hoverFrame(id,i*16,0,false))
    expect(new Set(phase).size,id).toBe(8)
    expect(phase.every(x=>x>=0&&x<8)).toBe(true)
    expect(hoverFrame(id,0,0,false)).not.toBe(hoverFrame(id,0,1,false))
    expect(hoverFrame(id,900,0,true)).toBe(8)
  }
  for(const id of ['shore-plover','warden','ash-wolf','merchant','knell-knight','altar-griffin']) expect(hoverFrame(id,400,1,false)).toBe(8)
})

it.each([
  ['rust-skeleton', 'bone-swordsman'],
  ['shield-skeleton', 'bone-guard'],
  ['bow-skeleton', 'bone-archer'],
])('%s 沿用獵物的整身動作、身形和骨音，保留普通怪身分', (kind, form) => {
  const hunt = 'hunt-' + form
  expect(huntForm(kind)).toBeUndefined()
  expect(fullFrameKey(monsterTexture(kind))).toBe('frames/forms/' + form)
  expect(new CreatureMotion(kind, 1).gait).toBe(new CreatureMotion(hunt, 2).gait)
  expect(monsterSizes.get(kind)).toBe(monsterSizes.get(hunt))
  const { body, strike, cry, rate } = profiles[hunt]
  expect(profiles[kind]).toMatchObject({ body, strike, cry })
  expect(rate - profiles[kind].rate).toBeCloseTo(.01, 4)
})

it('爐腹食人魔以重踏步伐移動，身形大於盾兵，重擊配肉身與低吼', () => {
  const kind = 'kiln-ogre'
  expect(new CreatureMotion(kind, 1).gait).toBe('stomp')
  expect(fullFrameKey(monsterTexture(kind))).toBe('frames/monsters/kiln-ogre')
  expect(monsterSizes.get(kind)).toBeGreaterThan(monsterSizes.get('shield-skeleton')!)
  expect(profiles[kind]).toEqual({ body: 'flesh', strike: 'blunt', rate: .78, cry: 'bellow' })
})
