import { it,expect } from 'vitest'
import { hunts } from '../data/hunts'
import { CreatureMotion, playerIdentity } from './creature-motion'
import { fullFrameKey, fullFrameIndex } from './full-frames'
import { monsterTexture } from './art'

it('卷軸形態與對應獵物共用圖集和步距，變回人類後恢復職業動作',()=>{
  for (const h of hunts){
    const look = new CreatureMotion(playerIdentity('warden',h.formId),0)
    const wild = new CreatureMotion(h.kind,7)
    expect(look.gait).toBe(wild.gait)
    expect(look.form).toBe(h.formId)
    expect(fullFrameKey(monsterTexture(wild.kind))).toBe('frames/forms/'+h.formId)
    expect(fullFrameIndex(look.gait,2,120)).toBe(fullFrameIndex(wild.gait,2,120))
  }
  expect(new CreatureMotion(playerIdentity('ashhunter'),0).gait).toBe('draw')
  expect(new CreatureMotion(playerIdentity('warden'),0).gait).toBe('walk')
})
